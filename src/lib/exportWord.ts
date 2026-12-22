import { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } from 'docx';
import type { ExportItem, ExportModel } from './exportModel';
import { answerText, optionText } from './exportModel';
import { DIFFICULTY_LABEL } from './decks';

const FONT = 'PingFang SC';
const INK = '1C1C1E';
const MUTED = '6C6C70';
const ACCENT = '0062CC';
const LINE = 'E5E5EA';
const WARM = '007AFF';

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function run(text: string, opts: { bold?: boolean; color?: string; size?: number; italics?: boolean } = {}): TextRun {
  return new TextRun({
    text,
    font: FONT,
    bold: opts.bold,
    italics: opts.italics,
    color: opts.color ?? INK,
    size: opts.size ?? 21
  });
}

function paragraph(
  children: TextRun[],
  opts: { align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; indent?: number; keepNext?: boolean; border?: boolean } = {}
): Paragraph {
  return new Paragraph({
    children,
    alignment: opts.align,
    spacing: { before: opts.before ?? 0, after: opts.after ?? 100, line: 340 },
    indent: opts.indent ? { left: opts.indent } : undefined,
    keepNext: opts.keepNext,
    border: opts.border
      ? { bottom: { color: LINE, style: BorderStyle.SINGLE, size: 4, space: 10 } }
      : undefined
  });
}

function labeled(label: string, value: string, labelColor: string, indent = 0): Paragraph[] {
  const lines = value
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const out: Paragraph[] = [];
  lines.forEach((line, idx) => {
    const children: TextRun[] = [];
    if (idx === 0 && label) children.push(run(label, { bold: true, color: labelColor }));
    children.push(run(line));
    out.push(paragraph(children, { indent: indent || undefined, after: idx === lines.length - 1 ? 110 : 50 }));
  });
  return out;
}

function keyPointParagraphs(points: string[]): Paragraph[] {
  const clean = points.map((p) => p.trim()).filter(Boolean);
  if (!clean.length) return [];
  const out: Paragraph[] = [];
  out.push(paragraph([run('【重点记忆】', { bold: true, color: WARM })], { after: 50 }));
  for (const p of clean) {
    out.push(
      new Paragraph({
        children: [run('• ', { bold: true, color: WARM }), run(p, { color: INK })],
        spacing: { after: 45, line: 330 },
        indent: { left: 360, hanging: 180 }
      })
    );
  }
  return out;
}

function buildQuestionChildren(item: ExportItem, model: ExportModel): Paragraph[] {
  const q = item.question;
  const { include } = model;
  const children: Paragraph[] = [];

  const stemPrefix = `${item.number}. `;
  const tags: string[] = [];
  if (q.multiple && q.type === 'mcq') tags.push('多选');
  if (q.difficulty) tags.push(DIFFICULTY_LABEL[q.difficulty] ?? '');
  const tagText = tags.filter(Boolean).join(' · ');

  const stemLines = q.stem.split('\n').map((l) => l.trim()).filter(Boolean);
  stemLines.forEach((line, idx) => {
    const runs: TextRun[] = [];
    if (idx === 0) runs.push(run(stemPrefix, { bold: true, color: ACCENT }));
    runs.push(run(line, { bold: true }));
    if (idx === 0 && tagText) runs.push(run(`  [${tagText}]`, { color: MUTED, size: 17 }));
    children.push(paragraph(runs, { after: 90, keepNext: true }));
  });

  if (q.type === 'mcq' && q.options.length) {
    for (const opt of q.options) {
      children.push(
        new Paragraph({
          children: [run(`${opt.label}. `, { bold: true, color: MUTED }), run(opt.text)],
          spacing: { after: 50, line: 330 },
          indent: { left: 360, hanging: 180 }
        })
      );
    }
    children.push(paragraph([], { after: 30 }));
  }

  if (include.answer) {
    const ans = answerText(q);
    if (q.type === 'mcq' || q.type === 'judge') {
      children.push(paragraph([run('【答案】', { bold: true, color: ACCENT }), run(ans, { bold: true, color: ACCENT })], { after: 100 }));
    } else {
      children.push(...labeled('【参考答案】', ans, ACCENT));
    }
  }
  if (include.explanation) children.push(...labeled('【解析】', q.explanation || '（暂无解析）', MUTED));
  if (include.detailed) children.push(...labeled('【知识点详解】', q.detailedSummary || '（暂无详细总结）', ACCENT));
  if (include.brief) children.push(...labeled('【简略总结】', q.briefSummary || '（暂无简略总结）', ACCENT));
  if (include.keyPoints) children.push(...keyPointParagraphs(q.keyPoints));

  children.push(paragraph([], { after: 130, border: true }));
  return children;
}

function buildNotesChildren(model: ExportModel): Paragraph[] {
  const { include } = model;
  const children: Paragraph[] = [];
  children.push(paragraph([run('知识点手册', { bold: true, size: 30, color: ACCENT })], { before: 160, after: 140, keepNext: true }));
  model.notes.forEach((note, idx) => {
    children.push(
      paragraph(
        [run(`${String(idx + 1).padStart(2, '0')}  `, { bold: true, color: WARM }), run(note.title, { bold: true, size: 24, color: INK })],
        { before: 120, after: 90, keepNext: true }
      )
    );
    if (include.detailed) children.push(...labeled('【详细总结】', note.detailed || '（暂无详细总结）', ACCENT));
    if (include.brief) children.push(...labeled('【简略总结】', note.brief || '（暂无简略总结）', ACCENT));
    if (include.keyPoints) children.push(...keyPointParagraphs(note.keyPoints));
    children.push(paragraph([], { after: 120, border: true }));
  });
  return children;
}

export async function buildWordBlob(model: ExportModel): Promise<Blob> {
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 80, line: 320 },
      children: [run(model.title, { bold: true, size: 40, color: INK })]
    })
  );
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: 300 },
      border: { bottom: { color: LINE, style: BorderStyle.SINGLE, size: 4, space: 14 } },
      children: [run(model.subtitle, { color: MUTED, size: 18 })]
    })
  );

  if (model.range === 'notes') {
    children.push(...buildNotesChildren(model));
  } else {
    model.sections.forEach((section, idx) => {
      children.push(
        paragraph(
          [run(`${CN_NUM[idx] ?? idx + 1}、${section.title}`, { bold: true, size: 28, color: ACCENT })],
          { before: 240, after: 140, keepNext: true }
        )
      );
      section.items.forEach((item) => {
        children.push(...buildQuestionChildren(item, model));
      });
    });
  }

  const doc = new Document({
    creator: '拾页',
    title: `${model.title} · ${model.subtitle}`,
    description: '由拾页生成的期末复习文档',
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 21, color: INK },
          paragraph: { spacing: { line: 340, after: 100 } }
        }
      }
    },
    sections: [
      {
        properties: {
          page: {
            margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 }
          }
        },
        children
      }
    ]
  });

  return Packer.toBlob(doc);
}

export function wordOptionText(q: ExportItem['question']): string {
  return optionText({ number: 0, question: q });
}
