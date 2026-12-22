import { useMemo, useState } from 'react';
import { Check, Download, FileText, LoaderCircle, Sparkles } from 'lucide-react';
import type { ExportOptions, ExportRange, StudySet, ToastTone } from '../types';
import { RANGE_FILE_TAG, RANGE_LABEL, buildExportModel } from '../lib/exportModel';
import { buildWordBlob } from '../lib/exportWord';
import { buildPdfBlob } from '../lib/exportPdf';
import { cn, downloadBlob, sanitizeFilename } from '../lib/utils';
import { Sheet } from './ui';

interface Props {
  set: StudySet;
  onClose: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

type IncludeKey = keyof ExportOptions['include'];

const RANGE_OPTIONS: ExportRange[] = ['all', 'choice', 'fillshort', 'mcq', 'judge', 'fill', 'short', 'wrong', 'unmastered', 'notes'];

const INCLUDE_LABELS: Array<{ key: IncludeKey; label: string; hint?: string }> = [
  { key: 'question', label: '题目' },
  { key: 'answer', label: '参考答案', hint: '选择题、判断题和填空、简答的答案' },
  { key: 'explanation', label: '解析', hint: '为什么这样作答' },
  { key: 'detailed', label: '详细总结', hint: '完整知识点梳理' },
  { key: 'brief', label: '简略总结', hint: '选择题逐项说明对错原因' },
  { key: 'keyPoints', label: '重点记忆', hint: '必须记住的关键词与结论' }
];

const DEFAULT_INCLUDE: ExportOptions['include'] = {
  question: true,
  answer: true,
  explanation: true,
  detailed: false,
  brief: false,
  keyPoints: false
};

const NOTES_INCLUDE: ExportOptions['include'] = {
  question: true,
  answer: false,
  explanation: false,
  detailed: true,
  brief: false,
  keyPoints: true
};

export function ExportModal({ set, onClose, onToast }: Props) {
  const [range, setRange] = useState<ExportRange>('all');
  const [include, setInclude] = useState<ExportOptions['include']>({ ...DEFAULT_INCLUDE });
  const [word, setWord] = useState(true);
  const [pdf, setPdf] = useState(false);
  const [busy, setBusy] = useState<null | 'word' | 'pdf'>(null);
  const [pdfProgress, setPdfProgress] = useState<{ done: number; total: number } | null>(null);
  const [wordDone, setWordDone] = useState(false);

  const options: ExportOptions = { formats: { word, pdf }, range, include };

  const model = useMemo(() => buildExportModel(set, options), [set, range, include, word, pdf]);

  const noteContentSelected = include.detailed || include.brief || include.keyPoints;
  const noteCount = useMemo(() => {
    if (range !== 'notes') return 0;
    return model.notes.length;
  }, [model, range]);

  const applyPreset = (preset: 'fill' | 'wrong' | 'notes') => {
    setWordDone(false);
    if (preset === 'fill') {
      setRange('fillshort');
      setInclude({ question: true, answer: true, explanation: false, detailed: false, brief: false, keyPoints: false });
    } else if (preset === 'wrong') {
      setRange('wrong');
      setInclude({ question: true, answer: true, explanation: true, detailed: false, brief: true, keyPoints: true });
    } else {
      setRange('notes');
      setInclude({ ...NOTES_INCLUDE });
    }
  };

  const changeRange = (next: ExportRange) => {
    setWordDone(false);
    setRange(next);
    if (next === 'notes') {
      if (!include.detailed && !include.brief && !include.keyPoints) setInclude({ ...NOTES_INCLUDE });
    } else if (range === 'notes') {
      setInclude({ ...DEFAULT_INCLUDE });
    }
  };

  const toggleInclude = (key: IncludeKey) => {
    if (key === 'question') return;
    setWordDone(false);
    setInclude((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleFormat = (fmt: 'word' | 'pdf') => {
    if (busy) return;
    setWordDone(false);
    if (fmt === 'word') setWord((v) => !v);
    else setPdf((v) => !v);
  };

  const nothingToExport =
    range === 'notes' ? noteCount === 0 || !noteContentSelected : model.total === 0;
  const noFormat = !word && !pdf;

  const exportNow = async () => {
    if (busy) return;
    if (noFormat) {
      onToast('请至少选择一种导出格式（Word 或 PDF）。', 'info');
      return;
    }
    if (nothingToExport) {
      if (range === 'notes' && !noteContentSelected) onToast('知识点手册请至少勾选详细总结、简略总结或重点记忆中的一项。', 'info');
      else onToast('当前范围内没有可导出的内容，请更换导出范围。', 'info');
      return;
    }
    const built = buildExportModel(set, options);
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const base = sanitizeFilename(`${set.title || '复习资料'}-${RANGE_FILE_TAG[range] || '导出'}-${stamp}`);

    // 浏览器会拦截同一手势里的连续下载：两种格式都选时，先下载 Word，再由用户再点一次下载 PDF。
    const both = word && pdf;
    const step: 'word' | 'pdf' = both ? (wordDone ? 'pdf' : 'word') : word ? 'word' : 'pdf';

    try {
      if (step === 'word') {
        setBusy('word');
        const blob = await buildWordBlob(built);
        downloadBlob(blob, `${base}.docx`);
        if (both) {
          setWordDone(true);
          setBusy(null);
          onToast('Word 文档已开始下载。请再点一次「继续导出 PDF」。', 'success');
          return;
        }
        onToast('已开始下载 Word 文档。', 'success');
        onClose();
      } else {
        setBusy('pdf');
        setPdfProgress({ done: 0, total: 1 });
        const blob = await buildPdfBlob(built, (done, total) => setPdfProgress({ done, total }));
        downloadBlob(blob, `${base}.pdf`);
        onToast(both ? 'PDF 文档已开始下载，Word 和 PDF 均已导出。' : '已开始下载 PDF 文档。', 'success');
        onClose();
      }
    } catch (err) {
      onToast(err instanceof Error ? `导出失败：${err.message}` : '导出失败，请重试。', 'error');
    } finally {
      setBusy(null);
      setPdfProgress(null);
    }
  };

  const visibleInclude = INCLUDE_LABELS.filter((item) => {
    if (range === 'notes') return ['detailed', 'brief', 'keyPoints'].includes(item.key);
    return true;
  });

  const exportButtonLabel = busy === 'word'
    ? '正在生成 Word 文档…'
    : busy === 'pdf'
      ? pdfProgress && pdfProgress.total > 0
        ? `正在排版 PDF（${Math.min(pdfProgress.done + 1, pdfProgress.total)}/${pdfProgress.total}）…`
        : '正在排版 PDF…'
      : word && pdf
        ? wordDone
          ? '继续导出 PDF（.pdf）'
          : '先导出 Word（.docx）'
        : word
          ? '导出 Word 文档'
          : '导出 PDF 文档';

  return (
    <Sheet
      title="导出复习文档"
      subtitle={`${set.title || '未命名资料集'} · ${set.questions.length} 道题`}
      onClose={() => {
        if (!busy) onClose();
      }}
      wide
      footer={
        <div className="export-foot">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={Boolean(busy)}>
            取消
          </button>
          <button type="button" className="btn btn-primary export-submit" onClick={() => void exportNow()} disabled={Boolean(busy) || nothingToExport || noFormat}>
            {busy ? <LoaderCircle size={17} className="spin" /> : <Download size={17} />}
            {exportButtonLabel}
          </button>
        </div>
      }
    >
      <div className="preset-row" aria-label="快捷导出方案">
        <button type="button" className="preset-chip" onClick={() => applyPreset('fill')} disabled={Boolean(busy)}>
          <Sparkles size={14} />
          填空简答 · 题目 + 答案
        </button>
        <button type="button" className="preset-chip" onClick={() => applyPreset('wrong')} disabled={Boolean(busy)}>
          <Sparkles size={14} />
          错题 · 含解析
        </button>
        <button type="button" className="preset-chip" onClick={() => applyPreset('notes')} disabled={Boolean(busy)}>
          <Sparkles size={14} />
          知识点手册
        </button>
      </div>
      <p className="preset-hint">快捷方案只会改变下面的勾选项，你仍然可以自由调整。</p>

      <div className="export-section">
        <span className="field-label">导出范围</span>
        <select className="select" value={range} onChange={(e) => changeRange(e.target.value as ExportRange)} disabled={Boolean(busy)} aria-label="导出范围">
          {RANGE_OPTIONS.map((value) => (
            <option key={value} value={value}>
              {RANGE_LABEL[value]}
            </option>
          ))}
        </select>
      </div>

      <div className="export-section">
        <span className="field-label">包含内容</span>
        <div className="check-grid">
          {visibleInclude.map((item) => {
            const checked = include[item.key];
            const locked = item.key === 'question';
            return (
              <button
                key={item.key}
                type="button"
                className={cn('check-chip', checked && 'is-checked')}
                aria-pressed={checked}
                onClick={() => toggleInclude(item.key)}
                disabled={locked || Boolean(busy)}
                title={item.hint}
              >
                <span className="check-box">{checked ? <Check size={13} /> : null}</span>
                <span className="check-text">
                  <span className="check-label">{item.label}</span>
                  {item.hint ? <span className="check-hint">{item.hint}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
        {range !== 'notes' ? (
          <p className="field-hint">题目始终包含。勾选「简略总结」时，选择题和判断题会保留逐项对错原因；填空题、简答题会保留速记提示与易错点。</p>
        ) : null}
      </div>

      <div className="export-section">
        <span className="field-label">导出格式（可同时选择）</span>
        <div className="format-grid">
          <button type="button" className={cn('format-option', word && 'is-checked')} aria-pressed={word} onClick={() => toggleFormat('word')} disabled={Boolean(busy)}>
            <span className="format-icon format-word">
              <FileText size={20} />
            </span>
            <span className="format-text">
              <strong>Word</strong>
              <span>.docx · 可继续编辑</span>
            </span>
            <span className="check-box">{word ? <Check size={13} /> : null}</span>
          </button>
          <button type="button" className={cn('format-option', pdf && 'is-checked')} aria-pressed={pdf} onClick={() => toggleFormat('pdf')} disabled={Boolean(busy)}>
            <span className="format-icon format-pdf">
              <FileText size={20} />
            </span>
            <span className="format-text">
              <strong>PDF</strong>
              <span>.pdf · 排版固定，适合打印</span>
            </span>
            <span className="check-box">{pdf ? <Check size={13} /> : null}</span>
          </button>
        </div>
        <p className="field-hint">PDF 在浏览器本地排版，包含中文字体效果。同时选择两种格式时会分两步下载：先导出 Word，再点一次按钮继续导出 PDF（浏览器会拦截连续自动下载）。</p>
        {word && pdf && wordDone ? (
          <p className="field-hint export-step-hint">Word 已开始下载；保持当前内容不变，点击底部「继续导出 PDF」即可。</p>
        ) : null}
      </div>

      <div className={cn('export-summary', nothingToExport && 'is-empty')}>
        {nothingToExport ? (
          <span>当前范围内没有可导出的内容，请更换导出范围或勾选内容。</span>
        ) : range === 'notes' ? (
          <>
            <strong>将导出 {noteCount} 个知识点</strong>
            <span>{include.detailed ? '详细总结 ' : ''}{include.brief ? '简略总结 ' : ''}{include.keyPoints ? '重点记忆' : ''}</span>
          </>
        ) : (
          <>
            <strong>将导出 {model.total} 道题</strong>
            <span>
              {model.sections.map((s) => `${s.title} ${s.items.length}`).join(' · ') || '无题目'}
              {' · '}
              {include.answer ? '含答案' : '不含答案'}
              {include.explanation ? ' · 含解析' : ''}
              {include.detailed ? ' · 含详细总结' : ''}
              {include.brief ? ' · 含简略总结' : ''}
              {include.keyPoints ? ' · 含重点记忆' : ''}
            </span>
          </>
        )}
      </div>
    </Sheet>
  );
}
