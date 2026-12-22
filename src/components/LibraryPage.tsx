import { useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  FileUp,
  KeyRound,
  LoaderCircle,
  Plus,
  Sparkles,
  Trash2,
  UploadCloud,
  X
} from 'lucide-react';
import type { Difficulty, GenerationOptions, QuestionType, SourceDoc, StudySet, ToastTone } from '../types';
import { isSupportedFile, parseFile } from '../lib/parsers';
import { makeSourceFromText } from '../lib/storage';
import { TYPE_LABEL } from '../lib/decks';
import { cn, formatFileSize, uid } from '../lib/utils';
import { Segmented, Stepper } from './ui';

interface Props {
  set: StudySet;
  apiReady: boolean;
  aiLabel: string;
  busy: boolean;
  onUpdateSet: (updater: (set: StudySet) => StudySet) => void;
  onParse: () => void;
  onGenerate: (options: GenerationOptions) => void;
  onGoSettings: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

const DEFAULT_COUNTS = { mcq: 5, judge: 3, fill: 3, short: 2 };

const DIFFICULTY_COPY: Record<Difficulty, string> = {
  easy: '基础识记与直接理解：概念、定义、公式条件、明显正误。',
  medium: '理解与辨析：比较易混概念、推理判断、简单应用。',
  hard: '综合与运用：跨知识点、材料分析、多步推理与易错陷阱。'
};

export function LibraryPage({ set, apiReady, aiLabel, busy, onUpdateSet, onParse, onGenerate, onGoSettings, onToast }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [importing, setImporting] = useState<{ name: string; message: string; progress: number } | null>(null);
  const [mode, setMode] = useState<'parse' | 'generate'>('parse');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteName, setPasteName] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [counts, setCounts] = useState({ ...DEFAULT_COUNTS });

  const totalChars = useMemo(() => set.sources.reduce((sum, s) => sum + s.chars, 0), [set.sources]);
  const totalRequested = counts.mcq + counts.judge + counts.fill + counts.short;
  const hasDocs = set.sources.length > 0;
  const canRun = apiReady && hasDocs && !busy;

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    if (importing) return;
    let added = 0;
    const errors: string[] = [];
    for (const file of files) {
      if (!isSupportedFile(file.name)) {
        errors.push(`${file.name}：不支持该格式`);
        continue;
      }
      setImporting({ name: file.name, message: '准备解析…', progress: 0.03 });
      try {
        const parsed = await parseFile(file, (message, progress) => {
          setImporting({ name: file.name, message, progress: typeof progress === 'number' ? progress : 0.3 });
        });
        const doc: SourceDoc = {
          id: uid('src'),
          name: file.name,
          ext: file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase(),
          size: file.size,
          addedAt: Date.now(),
          text: parsed.text,
          chars: parsed.text.length,
          pages: parsed.pages,
          kind: 'file'
        };
        onUpdateSet((s) => ({ ...s, sources: [...s.sources, doc] }));
        added += 1;
      } catch (err) {
        errors.push(`${file.name}：${err instanceof Error ? err.message : '解析失败'}`);
      } finally {
        setImporting(null);
      }
    }
    if (inputRef.current) inputRef.current.value = '';
    if (added > 0 && !errors.length) onToast(`已导入 ${added} 份资料，可以开始解析或出题了。`, 'success');
    else if (added > 0 && errors.length) onToast(`已导入 ${added} 份资料；${errors.length} 份失败：${errors[0]}`, 'info');
    else if (errors.length) onToast(errors[0], 'error');
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) void addFiles(e.dataTransfer.files);
  };

  const removeSource = (id: string) => {
    onUpdateSet((s) => ({ ...s, sources: s.sources.filter((x) => x.id !== id) }));
  };

  const addPastedText = () => {
    const text = pasteText.trim();
    if (!text) {
      onToast('先粘贴一些文字或讲义内容。', 'info');
      return;
    }
    const doc = makeSourceFromText(pasteName.trim() || `粘贴的文字 ${set.sources.length + 1}`, text);
    onUpdateSet((s) => ({ ...s, sources: [...s.sources, doc] }));
    setPasteText('');
    setPasteName('');
    setPasteOpen(false);
    onToast('已添加为文本资料。', 'success');
  };

  const extClass = (doc: SourceDoc) => {
    const ext = doc.ext.toLowerCase();
    if (ext === 'pdf') return 'ext-pdf';
    if (ext === 'pptx' || ext === 'ppt') return 'ext-ppt';
    if (ext === 'docx' || ext === 'doc') return 'ext-doc';
    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') return 'ext-xls';
    if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext)) return 'ext-img';
    return 'ext-txt';
  };

  return (
    <div className="page library-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">资料与出题</p>
          <h1>把资料放进来</h1>
          <p className="page-sub">{set.title} · 已有 {set.questions.length} 道题</p>
        </div>
      </header>

      {!apiReady ? (
        <div className="notice notice-warn">
          <div className="notice-icon">
            <KeyRound size={18} />
          </div>
          <div className="notice-text">
            <strong>尚未配置 AI 接口</strong>
            <span>可以先导入资料；解析和出题前，需要在设置里填写 API Key。</span>
          </div>
          <button type="button" className="notice-action" onClick={onGoSettings}>
            去设置
          </button>
        </div>
      ) : null}

      <section className="card import-card">
        <div className="section-head">
          <div>
            <p className="section-kicker">第一步</p>
            <h3>导入资料</h3>
          </div>
          {hasDocs ? <span className="soft-badge">{set.sources.length} 份 · {totalChars.toLocaleString()} 字</span> : null}
        </div>

        <div
          className={cn('dropzone', dragging && 'is-dragging', importing && 'is-busy')}
          onDragOver={(e) => {
            e.preventDefault();
            if (!importing) setDragging(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setDragging(false);
          }}
          onDrop={onDrop}
          onClick={() => {
            if (!importing) inputRef.current?.click();
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !importing) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept=".pdf,.pptx,.docx,.xlsx,.xls,.csv,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,.bmp"
            onChange={(e) => {
              if (e.target.files?.length) void addFiles(e.target.files);
            }}
          />
          {importing ? (
            <>
              <span className="drop-icon drop-icon-busy">
                <LoaderCircle size={24} className="spin" />
              </span>
              <strong className="drop-title">正在解析 {importing.name}</strong>
              <span className="drop-copy">{importing.message}</span>
              <div className="progress-track drop-progress">
                <span style={{ width: `${Math.round(Math.max(0.04, Math.min(1, importing.progress)) * 100)}%` }} />
              </div>
            </>
          ) : (
            <>
              <span className="drop-icon">
                <UploadCloud size={25} />
              </span>
              <strong className="drop-title">点击选择文件，或拖到这里</strong>
              <span className="drop-copy">PDF · PPTX · DOCX · XLSX / CSV · TXT / MD · 图片（JPG / PNG 等）</span>
              <span className="drop-hint">支持一次选择多个文件；图片首次识别需下载中文 OCR 模型</span>
            </>
          )}
        </div>

        <button type="button" className={cn('paste-toggle', pasteOpen && 'is-open')} onClick={() => setPasteOpen((v) => !v)}>
          <span className="paste-toggle-left">
            <FileText size={17} />
            没有文件？直接粘贴文字或讲义
          </span>
          {pasteOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
        {pasteOpen ? (
          <div className="paste-panel">
            <input
              className="input"
              placeholder="资料名称（可选），例如：操作系统第三章笔记"
              value={pasteName}
              onChange={(e) => setPasteName(e.target.value)}
            />
            <textarea
              className="textarea"
              rows={6}
              placeholder="把讲义、笔记或题库文字粘贴到这里…"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
            />
            <div className="paste-actions">
              <span className="field-hint">{pasteText.trim().length.toLocaleString()} 字</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={addPastedText}>
                <Plus size={16} />
                添加为资料
              </button>
            </div>
          </div>
        ) : null}

        {hasDocs ? (
          <div className="doc-list">
            {set.sources.map((doc) => {
              const open = expandedId === doc.id;
              const preview = doc.text.length > 3000 ? `${doc.text.slice(0, 3000)}\n\n…（仅预览前 3000 字）` : doc.text;
              return (
                <div className={cn('doc-item', open && 'is-open')} key={doc.id}>
                  <div className="doc-row">
                    <span className={cn('file-badge', extClass(doc))}>{(doc.ext || 'txt').toUpperCase().slice(0, 4)}</span>
                    <div className="doc-main">
                      <span className="doc-name" title={doc.name}>{doc.name}</span>
                      <span className="doc-meta">
                        {doc.chars.toLocaleString()} 字{doc.pages ? ` · ${doc.pages} 页` : ''}
                        {doc.kind === 'file' && doc.size ? ` · ${formatFileSize(doc.size)}` : ''}
                      </span>
                    </div>
                    <div className="doc-actions">
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm"
                        onClick={() => setExpandedId(open ? null : doc.id)}
                        aria-label={open ? '收起提取的文字' : '查看提取的文字'}
                        title="查看提取的文字"
                      >
                        {open ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-sm icon-btn-danger"
                        onClick={() => removeSource(doc.id)}
                        aria-label={`移除 ${doc.name}`}
                        title="移除资料"
                        disabled={busy}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  {open ? (
                    <div className="doc-preview">
                      <div className="doc-preview-head">
                        <span>提取的文字预览</span>
                        <button type="button" className="icon-btn icon-btn-xs" onClick={() => setExpandedId(null)} aria-label="收起">
                          <X size={14} />
                        </button>
                      </div>
                      <pre>{preview}</pre>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}
      </section>

      <section className="card ai-card" id="ai-task-card">
        <div className="section-head">
          <div>
            <p className="section-kicker">第二步</p>
            <h3>让 AI 帮你整理</h3>
          </div>
          <span className="soft-badge soft-badge-green">
            <Sparkles size={13} />
            {aiLabel}
          </span>
        </div>

        <Segmented
          ariaLabel="选择 AI 处理方式"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'parse', label: '解析原题库' },
            { value: 'generate', label: '按讲义出题' }
          ]}
        />

        {mode === 'parse' ? (
          <div className="task-panel">
            <p className="task-copy">
              适合<strong>已经有题目和答案</strong>的资料。AI 会识别题干、选项、答案，并为每道题补充知识点、详细总结和简略总结；简略总结会逐项说明每个选项为什么对或错。
            </p>
            <ul className="task-notes">
              <li><Check size={14} /> 原题答案以资料为准；原文没有答案时会标注「待核对」</li>
              <li><Check size={14} /> 新解析的题目会追加到当前资料集，自动跳过重复题目</li>
              <li><AlertCircle size={14} /> 如果导入的是讲义而不是题库，请改用「按讲义出题」</li>
            </ul>
            <div className="task-status-line">
              <span>{hasDocs ? `将处理全部 ${set.sources.length} 份资料（${totalChars.toLocaleString()} 字）` : '还没有资料，请先在上方导入'}</span>
            </div>
            <button type="button" className="btn btn-primary btn-block" disabled={!canRun} onClick={onParse}>
              {busy ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}
              {busy ? '正在处理，请稍候…' : 'AI 解析原题并总结知识点'}
            </button>
          </div>
        ) : (
          <div className="task-panel">
            <p className="task-copy">
              适合<strong>只有讲义、笔记或课件</strong>的资料。AI 会依据资料自动出题，先总结每道题的知识点并标出需要重点记忆的内容。
            </p>
            <div className="field-group">
              <span className="field-label">难度</span>
              <Segmented
                ariaLabel="出题难度"
                value={difficulty}
                onChange={setDifficulty}
                options={[
                  { value: 'easy', label: '简单' },
                  { value: 'medium', label: '中等' },
                  { value: 'hard', label: '困难' }
                ]}
              />
              <p className="field-hint">{DIFFICULTY_COPY[difficulty]}</p>
            </div>

            <div className="field-group">
              <div className="field-label-row">
                <span className="field-label">题量与题型</span>
                <span className="field-hint">共 {totalRequested} 题</span>
              </div>
              <div className="count-grid">
                {(['mcq', 'judge', 'fill', 'short'] as QuestionType[]).map((type) => (
                  <div className="count-cell" key={type}>
                    <span className="count-label">{TYPE_LABEL[type]}</span>
                    <Stepper
                      label={TYPE_LABEL[type]}
                      value={counts[type]}
                      min={0}
                      max={12}
                      onChange={(value) => setCounts((c) => ({ ...c, [type]: value }))}
                    />
                  </div>
                ))}
              </div>
              <p className="field-hint">填空题和简答题会先生成知识点总结与「重点记忆」标记，便于单独导出题目和答案。</p>
            </div>

            <div className="task-status-line">
              <span>{hasDocs ? `将依据全部 ${set.sources.length} 份资料出题` : '还没有资料，请先在上方导入'}</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-block"
              disabled={!canRun || totalRequested <= 0}
              onClick={() => onGenerate({ difficulty, ...counts })}
            >
              {busy ? <LoaderCircle size={18} className="spin" /> : <Sparkles size={18} />}
              {busy ? '正在出题，请稍候…' : totalRequested > 0 ? `AI 生成 ${totalRequested} 道题` : '请选择题量'}
            </button>
          </div>
        )}

        {!apiReady ? (
          <p className="task-api-hint">
            <KeyRound size={14} />
            配置 API Key 后才能使用 AI 功能。
            <button type="button" className="text-btn" onClick={onGoSettings}>
              前往设置
            </button>
          </p>
        ) : null}
      </section>
    </div>
  );
}
