import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import type { ExportModel, ExportNoteItem, ExportSection } from './exportModel';
import { answerText } from './exportModel';
import { DIFFICULTY_LABEL } from './decks';
import { escapeHtml } from './utils';

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function multiline(text: string): string {
  return escapeHtml(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('<br/>');
}

function fieldBlock(label: string, value: string, cls = ''): string {
  const body = multiline(value);
  if (!body) return '';
  return `<div class="exp-field ${cls}"><span class="exp-label">${escapeHtml(label)}</span><span class="exp-value">${body}</span></div>`;
}

function keyPointsBlock(points: string[]): string {
  const clean = points.map((p) => p.trim()).filter(Boolean);
  if (!clean.length) return '';
  return `<div class="exp-field exp-keypoints"><span class="exp-label exp-label-warm">【重点记忆】</span>${clean
    .map((p) => `<div class="exp-keypoint">· ${escapeHtml(p)}</div>`)
    .join('')}</div>`;
}

function renderQuestionBlock(item: ExportModel['sections'][number]['items'][number], model: ExportModel): string {
  const q = item.question;
  const { include } = model;
  const tags: string[] = [];
  if (q.multiple && q.type === 'mcq') tags.push('多选');
  if (q.difficulty) tags.push(DIFFICULTY_LABEL[q.difficulty] ?? '');
  const tagText = tags.filter(Boolean).join(' · ');

  const parts: string[] = [];
  parts.push(
    `<div class="exp-qhead"><span class="exp-num">${item.number}.</span><span class="exp-stem">${multiline(q.stem)}</span>${
      tagText ? `<span class="exp-tag">${escapeHtml(tagText)}</span>` : ''
    }</div>`
  );

  if (q.type === 'mcq' && q.options.length) {
    parts.push(
      `<div class="exp-options">${q.options
        .map((o) => `<div class="exp-option"><span class="exp-opt-label">${escapeHtml(o.label)}</span><span>${escapeHtml(o.text)}</span></div>`)
        .join('')}</div>`
    );
  }

  if (include.answer) {
    const label = q.type === 'mcq' || q.type === 'judge' ? '【答案】' : '【参考答案】';
    parts.push(fieldBlock(label, answerText(q), 'exp-answer'));
  }
  if (include.explanation) parts.push(fieldBlock('【解析】', q.explanation || '（暂无解析）'));
  if (include.detailed) parts.push(fieldBlock('【知识点详解】', q.detailedSummary || '（暂无详细总结）'));
  if (include.brief) parts.push(fieldBlock('【简略总结】', q.briefSummary || '（暂无简略总结）'));
  if (include.keyPoints) parts.push(keyPointsBlock(q.keyPoints));

  return `<div class="exp-block exp-q" data-export-block="1">${parts.join('')}</div>`;
}

function renderSection(section: ExportSection, index: number, model: ExportModel): string {
  const heading = `<div class="exp-block exp-sec" data-export-block="1"><span class="exp-sec-num">${CN_NUM[index] ?? index + 1}</span><span class="exp-sec-title">${escapeHtml(
    section.title
  )}</span><span class="exp-sec-count">${section.items.length} 题</span></div>`;
  return heading + section.items.map((item) => renderQuestionBlock(item, model)).join('');
}

function renderNote(note: ExportNoteItem, index: number, model: ExportModel): string {
  const { include } = model;
  const parts: string[] = [];
  parts.push(
    `<div class="exp-note-title"><span class="exp-note-num">${String(index + 1).padStart(2, '0')}</span><span>${escapeHtml(note.title)}</span></div>`
  );
  if (include.detailed) parts.push(fieldBlock('【详细总结】', note.detailed || '（暂无详细总结）'));
  if (include.brief) parts.push(fieldBlock('【简略总结】', note.brief || '（暂无简略总结）'));
  if (include.keyPoints) parts.push(keyPointsBlock(note.keyPoints));
  return `<div class="exp-block exp-note" data-export-block="1">${parts.join('')}</div>`;
}

function renderExportHtml(model: ExportModel): string {
  const cover = `<div class="exp-block exp-cover" data-export-block="1">
    <div class="exp-title">${escapeHtml(model.title)}</div>
    <div class="exp-subtitle">${escapeHtml(model.subtitle)}</div>
    <div class="exp-rule"></div>
  </div>`;

  if (model.range === 'notes') {
    const intro = `<div class="exp-block exp-sec" data-export-block="1"><span class="exp-sec-title">知识点手册</span></div>`;
    return cover + intro + model.notes.map((n, i) => renderNote(n, i, model)).join('');
  }
  return cover + model.sections.map((s, i) => renderSection(s, i, model)).join('');
}

export async function buildPdfBlob(model: ExportModel, onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const root = document.createElement('div');
  root.className = 'export-doc';
  root.innerHTML = renderExportHtml(model);
  document.body.appendChild(root);

  try {
    if (document.fonts?.ready) await document.fonts.ready;
    const blocks = Array.from(root.querySelectorAll<HTMLElement>('[data-export-block]'));
    const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait', compress: true });
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const margin = 42;
    const contentW = pageW - margin * 2;
    const contentH = pageH - margin * 2;
    let y = margin;
    let firstPage = true;

    const newPage = () => {
      pdf.addPage();
      y = margin;
    };

    for (let i = 0; i < blocks.length; i += 1) {
      const block = blocks[i];
      onProgress?.(i, blocks.length);
      const canvas = await html2canvas(block, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true
      });
      if (canvas.width <= 0 || canvas.height <= 0) continue;
      const pxPerPt = canvas.width / contentW;
      const pxPerPage = contentH * pxPerPt;

      // Avoid orphan blocks / headers at the very bottom of a page.
      if (!firstPage && margin + contentH - y < 42) {
        newPage();
      }
      if (firstPage) firstPage = false;

      let offset = 0;
      while (offset < canvas.height) {
        const availablePt = margin + contentH - y;
        if (availablePt < 24) {
          newPage();
        }
        const availablePx = Math.floor((margin + contentH - y) * pxPerPt);
        const slicePx = Math.min(canvas.height - offset, availablePx, Math.ceil(pxPerPage));
        if (slicePx <= 1) {
          newPage();
          continue;
        }
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = slicePx;
        const ctx = sliceCanvas.getContext('2d');
        if (!ctx) throw new Error('浏览器无法创建 PDF 画布。');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        ctx.drawImage(canvas, 0, offset, canvas.width, slicePx, 0, 0, canvas.width, slicePx);
        const sliceHeightPt = slicePx / pxPerPt;
        pdf.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', margin, y, contentW, sliceHeightPt, undefined, 'FAST');
        y += sliceHeightPt;
        offset += slicePx;
        if (offset < canvas.height) {
          newPage();
        }
      }
    }
    onProgress?.(blocks.length, blocks.length);

    // Plain ASCII footer avoids embedding an extra CJK font in jsPDF.
    const totalPages = pdf.getNumberOfPages();
    for (let p = 1; p <= totalPages; p += 1) {
      pdf.setPage(p);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(150, 150, 145);
      pdf.text(`${p} / ${totalPages}`, pageW / 2, pageH - 24, { align: 'center' });
    }
    return pdf.output('blob');
  } finally {
    root.remove();
  }
}
