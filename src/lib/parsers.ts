import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { cleanText } from './utils';

export type ProgressFn = (message: string, progress?: number) => void;

export interface ParsedFile {
  text: string;
  pages?: number;
}

const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'text']);
const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);
const SUPPORTED_EXTS = new Set([...TEXT_EXTS, 'pdf', 'docx', 'pptx', 'xlsx', 'xls', 'csv', ...IMAGE_EXTS]);

export function fileExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function isSupportedFile(name: string): boolean {
  return SUPPORTED_EXTS.has(fileExt(name));
}

export async function parseFile(file: File, onProgress: ProgressFn = () => {}): Promise<ParsedFile> {
  const ext = fileExt(file.name);
  const label = file.name;

  if (ext === 'doc') {
    throw new Error('暂不支持旧版 .doc 文件，请在 Word 中另存为 .docx 后再导入。');
  }
  if (ext === 'ppt') {
    throw new Error('暂不支持旧版 .ppt 文件，请在 PowerPoint 中另存为 .pptx 后再导入。');
  }
  if (ext === 'heic' || ext === 'heif') {
    throw new Error('暂不支持 HEIC 图片，请先转换为 JPG 或 PNG。');
  }
  if (!SUPPORTED_EXTS.has(ext)) {
    throw new Error(`不支持的文件格式：.${ext || '未知'}。支持 PDF、PPTX、DOCX、XLSX/CSV、TXT/MD 与常见图片。`);
  }

  let parsed: ParsedFile;
  if (TEXT_EXTS.has(ext)) {
    onProgress('读取文本…', 0.5);
    parsed = { text: await file.text() };
  } else if (ext === 'csv') {
    onProgress('读取表格…', 0.5);
    parsed = { text: await file.text() };
  } else if (ext === 'pdf') {
    parsed = await parsePdf(file, onProgress);
  } else if (ext === 'docx') {
    parsed = await parseDocx(file, onProgress);
  } else if (ext === 'pptx') {
    parsed = await parsePptx(file, onProgress);
  } else if (ext === 'xlsx' || ext === 'xls') {
    parsed = await parseSpreadsheet(file, onProgress);
  } else if (IMAGE_EXTS.has(ext)) {
    parsed = await parseImage(file, onProgress);
  } else {
    throw new Error(`暂不支持的文件格式：.${ext}`);
  }

  const text = cleanText(parsed.text);
  if (!text) {
    if (ext === 'pdf') {
      throw new Error('没有从这份 PDF 中提取到文字，它可能是扫描版或纯图片。可以截图后按图片导入识别。');
    }
    if (IMAGE_EXTS.has(ext)) {
      throw new Error('没有从图片中识别到文字，请换一张更清晰、文字更大的图片再试。');
    }
    throw new Error('没有从文件中提取到文字，请检查文件内容。');
  }
  return { ...parsed, text };
}

async function parsePdf(file: File, onProgress: ProgressFn): Promise<ParsedFile> {
  onProgress('读取 PDF…', 0.05);
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const pageTexts: string[] = [];
  try {
    for (let pageNo = 1; pageNo <= doc.numPages; pageNo += 1) {
      onProgress(`正在提取 PDF 文字 ${pageNo}/${doc.numPages}…`, pageNo / doc.numPages);
      const page = await doc.getPage(pageNo);
      const content = await page.getTextContent();
      let text = '';
      let lastY: number | null = null;
      for (const rawItem of content.items) {
        if (!('str' in rawItem)) continue;
        const item = rawItem as { str: string; hasEOL?: boolean; transform?: number[] };
        if (!item.str) {
          if (item.hasEOL) text += '\n';
          continue;
        }
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        const prevChar = text.slice(-1);
        const nextChar = item.str.slice(0, 1);
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2.5) {
          if (prevChar !== '\n') text += '\n';
        } else if (prevChar && prevChar !== '\n' && /[A-Za-z0-9)]/.test(prevChar) && /[A-Za-z0-9(]/.test(nextChar)) {
          text += ' ';
        }
        text += item.str;
        if (y !== null) lastY = y;
        if (item.hasEOL && !text.endsWith('\n')) text += '\n';
      }
      pageTexts.push(text.trim());
      page.cleanup();
    }
    return { text: pageTexts.filter(Boolean).join('\n\n'), pages: doc.numPages };
  } finally {
    await doc.cleanup().catch(() => undefined);
  }
}

const OPTION_LINE_START = /^[A-H][.．、]\s*/;

/**
 * Turn raw paragraph text (with \n for line breaks and \t for Word tab stops) into
 * readable lines. Option labels separated by tabs or breaks are put on their own lines
 * so extracted question banks keep "A. … B. … C. … D. …" readable for AI parsing.
 */
function normalizeParagraphText(raw: string): string[] {
  const lines: string[] = [];
  for (const rawLine of raw.replace(/\r/g, '').replace(/\u00a0/g, ' ').split('\n')) {
    let current = '';
    for (const segment of rawLine.split('\t')) {
      const clean = segment.replace(/[ \t]+/g, ' ').trim();
      if (!clean) continue;
      if (current && OPTION_LINE_START.test(clean)) {
        lines.push(current);
        current = clean;
      } else if (current) {
        current += ` ${clean}`;
      } else {
        current = clean;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function htmlToStructuredText(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const lines: string[] = [];

  const inlineRaw = (node: Node): string => {
    let out = '';
    const walk = (n: Node) => {
      if (n.nodeType === Node.TEXT_NODE) {
        out += n.textContent ?? '';
        return;
      }
      if (!(n instanceof HTMLElement)) {
        n.childNodes.forEach(walk);
        return;
      }
      const tag = n.tagName.toLowerCase();
      if (tag === 'br') {
        out += '\n';
        return;
      }
      if (tag === 'tab') {
        out += '\t';
        return;
      }
      n.childNodes.forEach(walk);
    };
    walk(node);
    return out;
  };

  const inlineText = (node: Node | null): string =>
    node ? normalizeParagraphText(inlineRaw(node)).join(' ') : '';

  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) return;
    if (!(node instanceof HTMLElement)) {
      node.childNodes.forEach(visit);
      return;
    }
    const tag = node.tagName.toLowerCase();
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr'));
      for (const tr of rows) {
        const cells = Array.from(tr.children)
          .filter((cell) => cell.tagName.toLowerCase() === 'td' || cell.tagName.toLowerCase() === 'th')
          .map((cell) => inlineText(cell))
          .filter(Boolean);
        if (cells.length) lines.push(cells.join(' | '));
      }
      return;
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children).filter((child) => child.tagName.toLowerCase() === 'li');
      if (items.length) {
        for (const li of items) {
          const t = inlineText(li);
          if (t) lines.push(`· ${t}`);
        }
        return;
      }
    }
    if (/^h[1-6]$/.test(tag)) {
      const parts = normalizeParagraphText(inlineRaw(node));
      if (parts.length) {
        lines.push('');
        lines.push(...parts);
      }
      return;
    }
    if (tag === 'p') {
      const parts = normalizeParagraphText(inlineRaw(node));
      if (parts.length) lines.push(...parts);
      return;
    }
    if (tag === 'br') {
      lines.push('');
      return;
    }
    node.childNodes.forEach(visit);
  };

  doc.body.childNodes.forEach(visit);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** Extract raw text from a WordprocessingML paragraph, keeping tabs and line breaks. */
function collectWordParagraphRaw(p: Element): string {
  let out = '';
  const walk = (n: Node) => {
    if (n.nodeType === Node.TEXT_NODE) return;
    if (!(n instanceof Element)) {
      n.childNodes.forEach(walk);
      return;
    }
    if (n.namespaceURI === WORD_NS) {
      if (n.localName === 't') {
        out += n.textContent ?? '';
        return;
      }
      if (n.localName === 'tab') {
        out += '\t';
        return;
      }
      if (n.localName === 'br' || n.localName === 'cr') {
        out += '\n';
        return;
      }
      if (n.localName === 'delText' || n.localName === 'instrText') return;
    }
    n.childNodes.forEach(walk);
  };
  walk(p);
  return out;
}

/** Robust fallback: read word/document.xml directly when mammoth cannot handle a file. */
async function extractDocxXmlText(arrayBuffer: ArrayBuffer): Promise<string> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(arrayBuffer);
  const entry = zip.file('word/document.xml');
  if (!entry) throw new Error('这份 Word 文档里没有找到正文内容。');
  const xml = await entry.async('string');
  const xmlDoc = new DOMParser().parseFromString(xml, 'application/xml');
  if (xmlDoc.getElementsByTagName('parsererror').length) {
    throw new Error('这份 Word 文档的正文无法读取。');
  }
  const blocks: string[] = [];

  const visitBlocks = (container: Element) => {
    for (const child of Array.from(container.children)) {
      if (child.namespaceURI !== WORD_NS) continue;
      const name = child.localName;
      if (name === 'p') {
        const lines = normalizeParagraphText(collectWordParagraphRaw(child));
        if (lines.length) blocks.push(lines.join('\n'));
      } else if (name === 'tbl') {
        for (const row of Array.from(child.getElementsByTagNameNS(WORD_NS, 'tr'))) {
          const cells = Array.from(row.children)
            .filter((cell) => cell.namespaceURI === WORD_NS && cell.localName === 'tc')
            .map((cell) => {
              const cellLines: string[] = [];
              for (const para of Array.from(cell.getElementsByTagNameNS(WORD_NS, 'p'))) {
                const lines = normalizeParagraphText(collectWordParagraphRaw(para));
                if (lines.length) cellLines.push(lines.join(' '));
              }
              return cellLines.join(' ').trim();
            })
            .filter(Boolean);
          if (cells.length) blocks.push(cells.join(' | '));
        }
      } else if (name === 'sdt' || name === 'sdtContent' || name === 'customXml') {
        visitBlocks(child);
      }
    }
  };

  const body = xmlDoc.getElementsByTagNameNS(WORD_NS, 'body')[0];
  if (body) visitBlocks(body);
  return blocks.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function parseDocx(file: File, onProgress: ProgressFn): Promise<ParsedFile> {
  onProgress('解析 Word 文档…', 0.2);
  const arrayBuffer = await file.arrayBuffer();
  let mammoth: (typeof import('mammoth'))['default'] | null = null;
  try {
    mammoth = (await import('mammoth')).default;
  } catch {
    mammoth = null;
  }
  if (mammoth) {
    try {
      const result = await mammoth.convertToHtml({ arrayBuffer });
      const text = htmlToStructuredText(result.value);
      if (text) return { text };
    } catch {
      // fall through to raw text / XML extraction
    }
    onProgress('改用纯文本方式提取…', 0.5);
    try {
      const fallback = await mammoth.extractRawText({ arrayBuffer });
      if (fallback.value.trim()) {
        return { text: normalizeParagraphText(fallback.value).join('\n') };
      }
    } catch {
      // fall through to direct XML extraction
    }
  }
  onProgress('改用 Word 原始结构提取…', 0.75);
  return { text: await extractDocxXmlText(arrayBuffer) };
}

async function parsePptx(file: File, onProgress: ProgressFn): Promise<ParsedFile> {
  onProgress('解析 PPT 幻灯片…', 0.1);
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slidePaths = Object.keys(zip.files)
    .map((path) => ({ path, match: path.match(/^ppt\/slides\/slide(\d+)\.xml$/) }))
    .filter((item): item is { path: string; match: RegExpMatchArray } => Boolean(item.match))
    .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));

  if (!slidePaths.length) throw new Error('这份 PPTX 里没有找到幻灯片内容。');
  const parser = new DOMParser();
  const slides: string[] = [];

  for (let i = 0; i < slidePaths.length; i += 1) {
    onProgress(`正在提取幻灯片 ${i + 1}/${slidePaths.length}…`, (i + 1) / slidePaths.length);
    const xml = await zip.file(slidePaths[i].path)!.async('string');
    const xmlDoc = parser.parseFromString(xml, 'application/xml');
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('a:p'));
    const lines: string[] = [];
    for (const p of paragraphs) {
      let runs = Array.from(p.getElementsByTagName('a:t'));
      if (!runs.length) runs = Array.from(p.getElementsByTagNameNS('*', 't'));
      const line = runs.map((r) => r.textContent ?? '').join('').trim();
      if (line) lines.push(line);
    }
    // Some PPTX files put text in unusual namespaces; fall back to all text nodes.
    if (!lines.length) {
      const all = Array.from(xmlDoc.getElementsByTagNameNS('*', 't'))
        .map((n) => (n.textContent ?? '').trim())
        .filter(Boolean);
      if (all.length) lines.push(all.join(' '));
    }
    if (lines.length) {
      slides.push(`【幻灯片 ${Number(slidePaths[i].match[1])}】\n${lines.join('\n')}`);
    }
  }
  return { text: slides.join('\n\n'), pages: slidePaths.length };
}

async function parseSpreadsheet(file: File, onProgress: ProgressFn): Promise<ParsedFile> {
  onProgress('解析表格…', 0.2);
  const mod = await import('xlsx');
  const XLSX = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const parts: string[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false }).trim();
    if (csv) parts.push(`【工作表：${name}】\n${csv}`);
  }
  return { text: parts.join('\n\n') };
}

let ocrWorkerPromise: Promise<import('tesseract.js').Worker> | null = null;
let ocrProgress: ProgressFn = () => {};

async function getOcrWorker(onProgress: ProgressFn): Promise<import('tesseract.js').Worker> {
  ocrProgress = onProgress;
  if (!ocrWorkerPromise) {
    const { createWorker } = await import('tesseract.js');
    ocrWorkerPromise = createWorker(['chi_sim', 'eng'], 1, {
      logger: (m) => {
        if (m.status === 'recognizing text') {
          ocrProgress(`正在识别图片文字 ${Math.round((m.progress || 0) * 100)}%…`, m.progress || 0);
        } else if (/language|traineddata/i.test(m.status)) {
          ocrProgress('首次识图需下载中文模型，请稍候…', typeof m.progress === 'number' ? m.progress * 0.3 : 0.15);
        } else if (/recognizing|initializ|load/i.test(m.status)) {
          ocrProgress('准备文字识别引擎…', 0.08);
        }
      },
      errorHandler: (e) => {
        console.warn('OCR worker:', e);
      }
    }).catch((err) => {
      ocrWorkerPromise = null;
      throw err;
    });
  }
  return ocrWorkerPromise;
}

async function parseImage(file: File, onProgress: ProgressFn): Promise<ParsedFile> {
  onProgress('准备识别图片文字…', 0.02);
  let worker: import('tesseract.js').Worker;
  try {
    worker = await getOcrWorker(onProgress);
  } catch (err) {
    ocrWorkerPromise = null;
    throw new Error(
      `图片文字识别组件加载失败，可能是网络无法访问 CDN（${err instanceof Error ? err.message : '未知错误'}）。请稍后重试，或把图片中的文字粘贴为文本。`
    );
  }
  onProgress('正在识别图片文字…', 0.1);
  try {
    const result = await worker.recognize(file);
    return { text: result.data.text };
  } catch (err) {
    throw new Error(`图片文字识别失败：${err instanceof Error ? err.message : '未知错误'}`);
  }
}
