import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Eye,
  Lightbulb,
  RotateCcw,
  Sparkles,
  Star,
  X
} from 'lucide-react';
import type { Mastery, Question } from '../types';
import { DIFFICULTY_LABEL, judgeSelection, typeLabel } from '../lib/decks';
import { cn } from '../lib/utils';
import { Segmented } from './ui';

interface Props {
  questions: Question[];
  title: string;
  summaryMode: 'detailed' | 'brief';
  onChangeSummaryMode: (mode: 'detailed' | 'brief') => void;
  onRate: (questionId: string, rating: Mastery, objectiveCorrect: boolean | null) => void;
  onClose: () => void;
  onRetry: (ids: string[]) => void;
}

interface SessionCounts {
  mastered: number;
  fuzzy: number;
  unfamiliar: number;
  correct: number;
  wrong: number;
}

const EMPTY_COUNTS: SessionCounts = { mastered: 0, fuzzy: 0, unfamiliar: 0, correct: 0, wrong: 0 };

export function Review({ questions, title, summaryMode, onChangeSummaryMode, onRate, onClose, onRetry }: Props) {
  const [index, setIndex] = useState(0);
  const [counts, setCounts] = useState<SessionCounts>(EMPTY_COUNTS);
  const [unfamiliarIds, setUnfamiliarIds] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (!questions.length) {
    return (
      <div className="review-overlay">
        <div className="review-finish">
          <h2>没有可复习的题目</h2>
          <button type="button" className="btn btn-primary" onClick={onClose}>返回</button>
        </div>
      </div>
    );
  }

  const current = questions[Math.min(index, questions.length - 1)];
  const progress = finished ? 1 : index / questions.length;
  const objectiveAttempts = counts.correct + counts.wrong;

  const handleRate = (questionId: string, rating: Mastery, objectiveCorrect: boolean | null) => {
    setCounts((c) => ({
      mastered: c.mastered + (rating === 'mastered' ? 1 : 0),
      fuzzy: c.fuzzy + (rating === 'fuzzy' ? 1 : 0),
      unfamiliar: c.unfamiliar + (rating === 'unfamiliar' ? 1 : 0),
      correct: c.correct + (objectiveCorrect === true ? 1 : 0),
      wrong: c.wrong + (objectiveCorrect === false ? 1 : 0)
    }));
    if (rating === 'unfamiliar') setUnfamiliarIds((ids) => (ids.includes(questionId) ? ids : [...ids, questionId]));
    onRate(questionId, rating, objectiveCorrect);
    if (index + 1 >= questions.length) setFinished(true);
    else setIndex(index + 1);
  };

  return (
    <div className="review-overlay" role="dialog" aria-modal="true" aria-label="卡片复习">
      <header className="review-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="退出复习">
          <X size={20} />
        </button>
        <div className="review-top-center">
          <span className="review-kicker">卡片复习</span>
          <span className="review-title">{title}</span>
        </div>
        <span className="review-counter" aria-live="polite">
          {finished ? questions.length : index + 1} / {questions.length}
        </span>
      </header>
      <div className="review-progress" aria-hidden="true">
        <span style={{ width: `${Math.round(progress * 100)}%` }} />
      </div>

      {finished ? (
        <main className="review-stage review-stage-finish">
          <section className="review-finish card">
            <span className="finish-mark">
              <BookOpen size={28} />
            </span>
            <p className="section-kicker">本轮完成</p>
            <h2>这一轮复习结束了</h2>
            <p className="review-finish-sub">共复习 {questions.length} 道题，掌握情况已自动保存。</p>
            <div className={cn('finish-grid', objectiveAttempts === 0 && 'finish-grid-three')}>
              <div className="finish-stat stat-mastered">
                <strong>{counts.mastered}</strong>
                <span>已掌握</span>
              </div>
              <div className="finish-stat stat-fuzzy">
                <strong>{counts.fuzzy}</strong>
                <span>模糊</span>
              </div>
              <div className="finish-stat stat-unfamiliar">
                <strong>{counts.unfamiliar}</strong>
                <span>未掌握</span>
              </div>
              {objectiveAttempts > 0 ? (
                <div className="finish-stat stat-accuracy">
                  <strong>{Math.round((counts.correct / objectiveAttempts) * 100)}%</strong>
                  <span>客观题正确率</span>
                </div>
              ) : null}
            </div>
            <div className="finish-actions">
              {unfamiliarIds.length > 0 ? (
                <button type="button" className="btn btn-primary btn-block" onClick={() => onRetry(unfamiliarIds)}>
                  <RotateCcw size={17} />
                  只练本轮未掌握的 {unfamiliarIds.length} 题
                </button>
              ) : null}
              <button type="button" className="btn btn-secondary btn-block" onClick={onClose}>
                返回书桌
              </button>
            </div>
            <p className="finish-tip">
              <Sparkles size={14} />
              标记「掌握」的题目不会进入待巩固队列，随时可以在「全部题目」里重新复习
            </p>
          </section>
        </main>
      ) : (
        <main className="review-stage">
          <div className="review-wrap">
            {index + 1 < questions.length ? <div className="review-layer layer-two" aria-hidden="true" /> : null}
            {index + 1 < questions.length ? <div className="review-layer layer-one" aria-hidden="true" /> : null}
            <AnimatePresence mode="wait" initial={false}>
              <ReviewItem
                key={current.id}
                question={current}
                summaryMode={summaryMode}
                onChangeSummaryMode={onChangeSummaryMode}
                onRate={handleRate}
              />
            </AnimatePresence>
          </div>
        </main>
      )}
    </div>
  );
}

interface ItemProps {
  question: Question;
  summaryMode: 'detailed' | 'brief';
  onChangeSummaryMode: (mode: 'detailed' | 'brief') => void;
  onRate: (questionId: string, rating: Mastery, objectiveCorrect: boolean | null) => void;
}

function ReviewItem({ question: q, summaryMode, onChangeSummaryMode, onRate }: ItemProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const objective = q.type === 'mcq' || q.type === 'judge';
  const correct = objective ? judgeSelection(q, selected) : null;
  const judgeOptions = [
    { label: '正确', text: '' },
    { label: '错误', text: '' }
  ];
  const options = q.type === 'judge' ? judgeOptions : q.options;
  const correctSet = new Set(
    q.type === 'mcq'
      ? q.answer.replace(/[^A-H]/g, '').split('')
      : q.type === 'judge' && q.answer
        ? [q.answer]
        : []
  );
  const canReveal = !objective || selected.length > 0;
  const isFillOrShort = q.type === 'fill' || q.type === 'short';
  const showKnowFirst = isFillOrShort;

  const summary = summaryMode === 'detailed' ? q.detailedSummary || q.briefSummary : q.briefSummary || q.detailedSummary;
  const summaryLabel = summaryMode === 'detailed' ? '详细总结' : '简略总结';

  const reveal = () => {
    if (!canReveal || revealed) return;
    setRevealed(true);
    window.setTimeout(() => {
      if (scrollRef.current) {
        // Keep the result in view on small screens without jumping past the question.
        scrollRef.current.scrollTo({ top: Math.min(scrollRef.current.scrollTop + 180, scrollRef.current.scrollHeight), behavior: 'smooth' });
      }
    }, 60);
  };

  const choose = (label: string) => {
    if (revealed) return;
    if (q.type === 'judge') {
      setSelected([label]);
      return;
    }
    if (q.multiple) {
      setSelected((prev) => (prev.includes(label) ? prev.filter((x) => x !== label) : [...prev, label].sort()));
    } else {
      setSelected([label]);
    }
  };

  const rate = (rating: Mastery) => {
    if (!revealed) return;
    onRate(q.id, rating, correct);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (/^(input|textarea|select)$/i.test(target.tagName) || target.isContentEditable)) return;
      if (!revealed) {
        if (e.key === ' ' || e.key === 'Enter') {
          if (target && target.tagName === 'BUTTON') return;
          e.preventDefault();
          reveal();
        }
        return;
      }
      if (e.key === '1') rate('unfamiliar');
      else if (e.key === '2') rate('fuzzy');
      else if (e.key === '3') rate('mastered');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <motion.div
      className="review-item"
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -24, scale: 0.98, transition: { duration: 0.16 } }}
      transition={{ type: 'spring', stiffness: 360, damping: 34 }}
    >
      <motion.article
        className="review-card"
        drag={revealed ? 'x' : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        onDragEnd={(_, info) => {
          if (!revealed) return;
          if (info.offset.x > 110) rate('mastered');
          else if (info.offset.x < -110) rate('unfamiliar');
        }}
      >
        <div className="review-card-scroll" ref={scrollRef}>
          <div className="card-topline">
            <span className={`type-pill type-pill-${q.type}`}>{typeLabel(q)}</span>
            {q.difficulty ? <span className="soft-tag">{DIFFICULTY_LABEL[q.difficulty]}</span> : null}
            {q.multiple && q.type === 'mcq' ? <span className="soft-tag">可多选</span> : null}
            {q.needsReview ? (
              <span className="soft-tag soft-tag-warn">
                <AlertCircle size={12} />
                待核对
              </span>
            ) : null}
            <span className="card-kp" title={q.knowledgePoint}>{q.knowledgePoint}</span>
          </div>

          {showKnowFirst ? (
            <section className="know-panel" aria-label="先看知识点">
              <div className="know-panel-head">
                <span className="know-panel-title">
                  <Lightbulb size={16} />
                  先看知识点
                </span>
                <Segmented
                  compact
                  ariaLabel="知识点总结详细程度"
                  value={summaryMode}
                  onChange={onChangeSummaryMode}
                  options={[
                    { value: 'detailed', label: '详细' },
                    { value: 'brief', label: '简略' }
                  ]}
                />
              </div>
              {q.keyPoints.length > 0 ? (
                <div className="key-chip-row know-key-row" aria-label="重点记忆">
                  {q.keyPoints.map((kp, i) => (
                    <span className="key-chip" key={`${kp}-${i}`}>
                      <Star size={11} />
                      {kp}
                    </span>
                  ))}
                </div>
              ) : null}
              <div className="know-summary">
                <span className="know-summary-label">{summaryLabel}</span>
                <div className="prose">{summary || '这道题还没有知识点总结，可以在「知识点」页面编辑补充。'}</div>
              </div>
            </section>
          ) : null}

          {showKnowFirst ? (
            <div className="know-divider">
              <span>试着自己作答</span>
            </div>
          ) : null}

          <h2 className="review-stem">{q.stem}</h2>

          {objective ? (
            <>
              {q.multiple && q.type === 'mcq' ? <p className="multi-hint">多选题：选出所有正确选项后，再查看答案。</p> : null}
              <div className={`option-list ${q.type === 'judge' ? 'option-list-judge' : ''}`} role={q.multiple ? 'group' : 'radiogroup'} aria-label="选项">
                {options.map((opt, idx) => {
                  const isSelected = selected.includes(opt.label);
                  const isCorrectOption = correctSet.has(opt.label);
                  const stateClass = !revealed
                    ? isSelected
                      ? 'is-selected'
                      : ''
                    : isCorrectOption
                      ? cn('is-correct', isSelected && 'is-selected')
                      : isSelected
                        ? 'is-wrong is-selected'
                        : '';
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      className={cn('option-btn', stateClass)}
                      aria-pressed={isSelected}
                      aria-disabled={revealed}
                      onClick={() => choose(opt.label)}
                    >
                      <span className="option-mark">{q.type === 'mcq' ? opt.label : opt.label.slice(0, 1)}</span>
                      <span className="option-text">{q.type === 'judge' ? opt.label : opt.text}</span>
                      {revealed && isCorrectOption ? (
                        <span className="option-state option-state-right" aria-label="正确选项">
                          <Check size={17} />
                        </span>
                      ) : revealed && isSelected && !isCorrectOption ? (
                        <span className="option-state option-state-wrong" aria-label="错误选择">
                          <X size={17} />
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="draft-box">
              {q.type === 'fill' ? (
                <input
                  className="input answer-input"
                  placeholder="在这里写下你的答案（可选）"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={revealed}
                  aria-label="你的答案"
                />
              ) : (
                <textarea
                  className="textarea answer-textarea"
                  rows={3}
                  placeholder="先写下你的答题要点（可选），再对照参考答案"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  disabled={revealed}
                  aria-label="你的答题要点"
                />
              )}
            </div>
          )}

          {revealed ? (
            <section className="answer-section" aria-live="polite">
              {objective ? (
                <>
                  <div className={cn('result-banner', correct === true ? 'is-correct' : correct === false ? 'is-wrong' : 'is-neutral')}>
                    <span className="result-icon">
                      {correct === true ? <CheckCircle2 size={19} /> : correct === false ? <X size={19} /> : <Eye size={19} />}
                    </span>
                    <div>
                      <strong>{correct === true ? '答对了' : correct === false ? '答错了' : '已显示答案'}</strong>
                      <span>
                        {q.answer ? `正确答案：${q.answer} · 你的选择：${selected.join('') || '未作答'}` : '这道题缺少参考答案，请核对题目。'}
                      </span>
                    </div>
                  </div>
                  {q.explanation ? (
                    <div className="explain-block">
                      <span className="block-label">解析</span>
                      <div className="prose">{q.explanation}</div>
                    </div>
                  ) : null}
                  <div className="summary-block">
                    <div className="summary-head">
                      <span className="block-label">知识点总结</span>
                      <Segmented
                        compact
                        ariaLabel="知识点总结详细程度"
                        value={summaryMode}
                        onChange={onChangeSummaryMode}
                        options={[
                          { value: 'detailed', label: '详细' },
                          { value: 'brief', label: '简略' }
                        ]}
                      />
                    </div>
                    {summaryMode === 'brief' ? (
                      <p className="summary-note">简略版会逐项说明每个选项为什么对、为什么错，或说明判断题怎样改才成立。</p>
                    ) : null}
                    <div className="prose summary-body">
                      {summary || `这道题还没有${summaryLabel}，可以在「知识点」页面编辑补充。`}
                    </div>
                    {q.keyPoints.length > 0 ? (
                      <div className="keypoints-block">
                        <span className="block-label block-label-warm">
                          <Star size={13} />
                          重点记忆
                        </span>
                        <div className="key-chip-row">
                          {q.keyPoints.map((kp, i) => (
                            <span className="key-chip" key={`${kp}-${i}`}>{kp}</span>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : (
                <>
                  {draft.trim() ? (
                    <div className="explain-block your-answer">
                      <span className="block-label">你的作答</span>
                      <div className="prose">{draft.trim()}</div>
                    </div>
                  ) : null}
                  <div className="answer-box">
                    <span className="block-label">参考答案</span>
                    <div className="prose answer-text">{q.answer || '（这道题缺少参考答案，请核对或编辑补充）'}</div>
                  </div>
                  {q.explanation ? (
                    <div className="explain-block">
                      <span className="block-label">解析</span>
                      <div className="prose">{q.explanation}</div>
                    </div>
                  ) : null}
                </>
              )}
            </section>
          ) : null}
        </div>
      </motion.article>

      <div className="review-actions">
        {!revealed ? (
          <>
            <button type="button" className="btn btn-primary btn-block review-reveal-btn" onClick={reveal} disabled={!canReveal}>
              <Eye size={18} />
              {isFillOrShort ? '查看参考答案' : '查看答案'}
            </button>
            <p className="review-action-hint">
              {objective && !canReveal
                ? q.multiple
                  ? '先选出所有你认为正确的选项'
                  : '先选一个答案，再看解析'
                : isFillOrShort
                  ? '先自己想一想；作答输入仅用于对照，不会上传'
                  : '按空格键也可以查看答案'}
            </p>
          </>
        ) : (
          <>
            <div className="rating-row" role="group" aria-label="标记掌握程度">
              <button type="button" className="rate-btn rate-unfamiliar" onClick={() => rate('unfamiliar')}>
                <span className="rate-dot" />
                <span className="rate-label">未掌握</span>
                <span className="rate-key">1</span>
              </button>
              <button type="button" className="rate-btn rate-fuzzy" onClick={() => rate('fuzzy')}>
                <span className="rate-dot" />
                <span className="rate-label">模糊</span>
                <span className="rate-key">2</span>
              </button>
              <button type="button" className="rate-btn rate-mastered" onClick={() => rate('mastered')}>
                <span className="rate-dot" />
                <span className="rate-label">掌握</span>
                <span className="rate-key">3</span>
              </button>
            </div>
            <p className="review-action-hint">左滑「未掌握」 · 右滑「掌握」 · 键盘 1 / 2 / 3</p>
          </>
        )}
      </div>
    </motion.div>
  );
}
