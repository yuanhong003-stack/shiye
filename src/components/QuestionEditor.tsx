import { useState } from 'react';
import { Check, Plus, Save, Trash2, X } from 'lucide-react';
import type { Difficulty, Question, QuestionOption, QuestionType } from '../types';
import { cleanText, cn, oneLine } from '../lib/utils';
import { Sheet } from './ui';

interface Props {
  question: Question;
  onSave: (question: Question) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const LETTERS = 'ABCDEFGH';

function relabel(options: QuestionOption[]): QuestionOption[] {
  return options.map((o, i) => ({ ...o, label: LETTERS[i] ?? String(i + 1) }));
}

export function QuestionEditor({ question, onSave, onDelete, onClose }: Props) {
  const [type, setType] = useState<QuestionType>(question.type);
  const [stem, setStem] = useState(question.stem);
  const [options, setOptions] = useState<QuestionOption[]>(
    question.type === 'mcq' && question.options.length ? relabel(question.options) : []
  );
  const [multiple, setMultiple] = useState(Boolean(question.multiple));
  const [answer, setAnswer] = useState(question.answer);
  const [explanation, setExplanation] = useState(question.explanation);
  const [knowledgePoint, setKnowledgePoint] = useState(question.knowledgePoint);
  const [detailedSummary, setDetailedSummary] = useState(question.detailedSummary);
  const [briefSummary, setBriefSummary] = useState(question.briefSummary);
  const [keyPointsText, setKeyPointsText] = useState(question.keyPoints.join('\n'));
  const [difficulty, setDifficulty] = useState<Difficulty | ''>(question.difficulty ?? '');
  const [needsReview, setNeedsReview] = useState(Boolean(question.needsReview));
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const changeType = (next: QuestionType) => {
    setType(next);
    setError('');
    if (next === 'mcq') {
      if (options.length < 2) setOptions([{ label: 'A', text: '' }, { label: 'B', text: '' }, { label: 'C', text: '' }, { label: 'D', text: '' }]);
      if (question.type !== 'mcq') setAnswer('');
    } else if (next === 'judge') {
      if (answer !== '正确' && answer !== '错误') setAnswer('正确');
      setMultiple(false);
    } else if (next === 'fill' || next === 'short') {
      if (question.type === 'mcq' || question.type === 'judge') setAnswer('');
      setMultiple(false);
    }
  };

  const updateOption = (index: number, text: string) => {
    setOptions((prev) => prev.map((o, i) => (i === index ? { ...o, text } : o)));
  };

  const addOption = () => {
    if (options.length >= 8) return;
    setOptions((prev) => relabel([...prev, { label: LETTERS[prev.length] ?? 'H', text: '' }]));
  };

  const removeLastOption = () => {
    if (options.length <= 2) return;
    setOptions((prev) => relabel(prev.slice(0, -1)));
  };

  const submit = () => {
    const cleanStem = cleanText(stem);
    if (!cleanStem) {
      setError('题干不能为空。');
      return;
    }
    const cleanOptions = relabel(options.map((o) => ({ label: o.label, text: oneLine(o.text) }))).filter((o) => o.text);
    let cleanAnswer = answer.trim();

    if (type === 'mcq') {
      if (options.length < 2) {
        setError('选择题至少需要两个选项。');
        return;
      }
      if (options.some((o) => !o.text.trim())) {
        setError('请填完每一个选项，或删掉多余的空选项。');
        return;
      }
      cleanAnswer = cleanAnswer.toUpperCase().replace(/[^A-H]/g, '');
      if (!cleanAnswer) {
        setError('请填写正确选项字母，例如 A 或 ABD。');
        return;
      }
      const labels = new Set(cleanOptions.map((o) => o.label));
      if (Array.from(cleanAnswer).some((ch) => !labels.has(ch))) {
        setError('答案字母超出了现有选项，请检查答案与选项。');
        return;
      }
      cleanAnswer = Array.from(new Set(cleanAnswer.split(''))).sort().join('');
      if (cleanAnswer.length === 1) setMultiple(false);
    } else if (type === 'judge') {
      if (cleanAnswer !== '正确' && cleanAnswer !== '错误') {
        setError('判断题答案只能是「正确」或「错误」。');
        return;
      }
    } else if (!cleanAnswer) {
      setError('请填写参考答案。');
      return;
    }

    const kp = keyPointsText
      .split('\n')
      .map((line) => oneLine(line))
      .filter(Boolean)
      .slice(0, 12);

    onSave({
      ...question,
      type,
      stem: cleanStem,
      options: type === 'mcq' ? cleanOptions : [],
      multiple: type === 'mcq' ? multiple || cleanAnswer.length > 1 : false,
      answer: type === 'mcq' || type === 'judge' ? cleanAnswer : cleanText(answer),
      explanation: cleanText(explanation),
      knowledgePoint: oneLine(knowledgePoint) || '未分类知识点',
      detailedSummary: cleanText(detailedSummary),
      briefSummary: cleanText(briefSummary),
      keyPoints: kp.length ? kp : [oneLine(knowledgePoint) || '未分类知识点'],
      difficulty: difficulty || undefined,
      needsReview
    });
  };

  return (
    <Sheet
      title="编辑题目"
      subtitle="修改题干、答案、知识点总结与重点记忆"
      onClose={onClose}
      wide
      footer={
        <div className="editor-foot">
          {!confirmDelete ? (
            <button
              type="button"
              className="btn btn-ghost-danger editor-delete"
              onClick={() => {
                setConfirmDelete(true);
                window.setTimeout(() => setConfirmDelete(false), 4000);
              }}
            >
              <Trash2 size={16} />
              删除题目
            </button>
          ) : (
            <button type="button" className="btn btn-danger editor-delete" onClick={() => onDelete(question.id)}>
              <Trash2 size={16} />
              再点一次确认删除
            </button>
          )}
          <div className="editor-foot-right">
            <button type="button" className="btn btn-secondary" onClick={onClose}>取消</button>
            <button type="button" className="btn btn-primary" onClick={submit}>
              <Save size={17} />
              保存修改
            </button>
          </div>
        </div>
      }
    >
      {error ? <div className="form-error" role="alert">{error}</div> : null}

      <div className="editor-grid">
        <div className="field-group">
          <label className="field-label" htmlFor="ed-type">题型</label>
          <select id="ed-type" className="select" value={type} onChange={(e) => changeType(e.target.value as QuestionType)}>
            <option value="mcq">选择题</option>
            <option value="judge">判断题</option>
            <option value="fill">填空题</option>
            <option value="short">简答题</option>
          </select>
        </div>
        <div className="field-group">
          <label className="field-label" htmlFor="ed-diff">难度</label>
          <select id="ed-diff" className="select" value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty | '')}>
            <option value="">不设置</option>
            <option value="easy">简单</option>
            <option value="medium">中等</option>
            <option value="hard">困难</option>
          </select>
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="ed-stem">题干</label>
        <textarea id="ed-stem" className="textarea" rows={3} value={stem} onChange={(e) => setStem(e.target.value)} />
      </div>

      {type === 'mcq' ? (
        <div className="field-group">
          <div className="field-label-row">
            <span className="field-label">选项</span>
            <label className="inline-check">
              <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />
              <span>多选题</span>
            </label>
          </div>
          <div className="option-editor">
            {options.map((opt, idx) => (
              <div className="option-editor-row" key={idx}>
                <span className="option-letter">{opt.label}</span>
                <input
                  className="input"
                  value={opt.text}
                  placeholder={`选项 ${opt.label} 的内容`}
                  onChange={(e) => updateOption(idx, e.target.value)}
                  aria-label={`选项 ${opt.label}`}
                />
              </div>
            ))}
          </div>
          <div className="option-editor-actions">
            <button type="button" className="text-btn" onClick={addOption} disabled={options.length >= 8}>
              <Plus size={15} /> 添加选项
            </button>
            <button type="button" className="text-btn text-btn-muted" onClick={removeLastOption} disabled={options.length <= 2}>
              <X size={15} /> 删除最后一个
            </button>
          </div>
          <label className="field-label" htmlFor="ed-answer">正确答案</label>
          <input
            id="ed-answer"
            className="input"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder={multiple ? '多个正确选项字母，如 ABD' : '选项字母，如 A'}
          />
          <p className="field-hint">只填字母。多选题可填连续的多个字母，例如 ABD。</p>
        </div>
      ) : null}

      {type === 'judge' ? (
        <div className="field-group">
          <label className="field-label" htmlFor="ed-judge-answer">正确答案</label>
          <select id="ed-judge-answer" className="select" value={answer} onChange={(e) => setAnswer(e.target.value)}>
            <option value="">请选择</option>
            <option value="正确">正确</option>
            <option value="错误">错误</option>
          </select>
        </div>
      ) : null}

      {type === 'fill' || type === 'short' ? (
        <div className="field-group">
          <label className="field-label" htmlFor="ed-text-answer">参考答案</label>
          <textarea id="ed-text-answer" className="textarea" rows={type === 'short' ? 5 : 3} value={answer} onChange={(e) => setAnswer(e.target.value)} />
        </div>
      ) : null}

      <div className="field-group">
        <label className="field-label" htmlFor="ed-explanation">解析</label>
        <textarea id="ed-explanation" className="textarea" rows={3} value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="为什么这样作答，以及容易出错的地方" />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="ed-kp">知识点名称</label>
        <input id="ed-kp" className="input" value={knowledgePoint} onChange={(e) => setKnowledgePoint(e.target.value)} placeholder="例如：进程与线程的区别" />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="ed-detailed">详细总结</label>
        <textarea id="ed-detailed" className="textarea" rows={5} value={detailedSummary} onChange={(e) => setDetailedSummary(e.target.value)} placeholder="完整梳理概念、原理、判断依据与易错点" />
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="ed-brief">简略总结</label>
        <textarea id="ed-brief" className="textarea" rows={4} value={briefSummary} onChange={(e) => setBriefSummary(e.target.value)} placeholder="选择题：逐项说明每个选项为什么对/错；判断题：说明为什么对/错、怎样改才成立" />
        <p className="field-hint">复习时切换到「简略总结」会显示这段内容。选择题请确保每个选项都有解释。</p>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="ed-keys">重点记忆</label>
        <textarea id="ed-keys" className="textarea" rows={4} value={keyPointsText} onChange={(e) => setKeyPointsText(e.target.value)} placeholder={'每行一个关键词或结论\n例如：\n进程是资源分配的基本单位\n线程是CPU调度的基本单位'} />
        <p className="field-hint">每行一条，最多 12 条。复习和导出时会被高亮为重点记忆。</p>
      </div>

      <div className="field-group">
        <label className="inline-check inline-check-card">
          <input type="checkbox" checked={needsReview} onChange={(e) => setNeedsReview(e.target.checked)} />
          <span>
            <strong>标记为待核对</strong>
            <span className="field-hint">AI 对答案或解析不确定时使用，卡片上会显示「待核对」。</span>
          </span>
        </label>
      </div>
    </Sheet>
  );
}
