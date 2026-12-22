import { useMemo, useState } from 'react';
import {
  BookMarked,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Lightbulb,
  LoaderCircle,
  Pencil,
  Play,
  Sparkles
} from 'lucide-react';
import type { Question, StudySet } from '../types';
import { MASTERY_LABEL, TYPE_LABEL, typeLabel } from '../lib/decks';
import { cn, formatDate, truncate } from '../lib/utils';
import { Segmented } from './ui';

interface Props {
  set: StudySet;
  apiReady: boolean;
  busy: boolean;
  summaryMode: 'detailed' | 'brief';
  onChangeSummaryMode: (mode: 'detailed' | 'brief') => void;
  onGenerateNotes: () => void;
  onGoSettings: () => void;
  onEditQuestion: (id: string) => void;
  onPracticeIds: (ids: string[], title: string) => void;
  onOpenLibrary: () => void;
}

interface Group {
  title: string;
  questions: Question[];
  detailed: string;
  brief: string;
  keyPoints: string[];
}

function longest(values: string[]): string {
  return values.reduce((best, cur) => (cur.trim().length > best.trim().length ? cur : best), '');
}

export function KnowledgePage({
  set,
  apiReady,
  busy,
  summaryMode,
  onChangeSummaryMode,
  onGenerateNotes,
  onGoSettings,
  onEditQuestion,
  onPracticeIds,
  onOpenLibrary
}: Props) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const groups = useMemo<Group[]>(() => {
    const map = new Map<string, Question[]>();
    for (const q of set.questions) {
      const title = q.knowledgePoint.trim() || '未分类知识点';
      const list = map.get(title) ?? [];
      list.push(q);
      map.set(title, list);
    }
    return Array.from(map.entries()).map(([title, questions]) => {
      const keyPoints: string[] = [];
      for (const q of questions) {
        for (const kp of q.keyPoints) {
          const t = kp.trim();
          if (t && !keyPoints.includes(t)) keyPoints.push(t);
        }
      }
      return {
        title,
        questions,
        detailed: longest(questions.map((q) => q.detailedSummary)),
        brief: longest(questions.map((q) => q.briefSummary)),
        keyPoints: keyPoints.slice(0, 10)
      };
    });
  }, [set.questions]);

  const hasAnything = set.notes.length > 0 || groups.length > 0;
  const canSummarize = apiReady && set.sources.length > 0 && !busy;

  return (
    <div className="page knowledge-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">知识点</p>
          <h1>先把知识读薄</h1>
          <p className="page-sub">{set.title} · {groups.length} 个知识点</p>
        </div>
      </header>

      <section className="card knowledge-toolbar">
        <div className="toolbar-row">
          <Segmented
            ariaLabel="选择总结详细程度"
            value={summaryMode}
            onChange={onChangeSummaryMode}
            options={[
              { value: 'detailed', label: '详细总结' },
              { value: 'brief', label: '简略总结' }
            ]}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onGenerateNotes}
            disabled={!canSummarize}
            title={!apiReady ? '请先配置 API' : set.sources.length === 0 ? '请先导入资料' : undefined}
          >
            {busy ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}
            {set.notes.length ? '重新生成知识点手册' : 'AI 生成知识点手册'}
          </button>
        </div>
        <p className="toolbar-hint">
          {summaryMode === 'detailed'
            ? '详细版会完整梳理概念、原理、判断依据和易错点，适合刚学完或需要系统理解时阅读。'
            : '简略版保留考前最需要的结论；选择题和判断题的简略总结会逐一说明每个选项为什么对、为什么错，或怎样改才成立。'}
        </p>
        {!apiReady ? (
          <p className="task-api-hint">
            <KeyRound size={14} />
            生成知识点手册需要先配置 API。
            <button type="button" className="text-btn" onClick={onGoSettings}>前往设置</button>
          </p>
        ) : null}
      </section>

      {!hasAnything ? (
        <section className="card empty-card">
          <span className="empty-icon">
            <Lightbulb size={26} />
          </span>
          <h2>还没有知识点</h2>
          <p>导入资料并让 AI 出题或解析原题后，这里会按知识点自动汇总；也可以直接生成一份知识点手册。</p>
          <button type="button" className="btn btn-secondary" onClick={onOpenLibrary}>
            去导入资料
          </button>
        </section>
      ) : null}

      {set.notes.length > 0 ? (
        <section className="stack-section">
          <div className="stack-head">
            <div>
              <p className="section-kicker">知识点手册</p>
              <h2>{set.notes.length} 个核心知识点</h2>
            </div>
            <span className="soft-badge">{summaryMode === 'detailed' ? '详细版' : '简略版'}</span>
          </div>
          <div className="note-list">
            {set.notes.map((note, idx) => {
              const body = summaryMode === 'detailed' ? note.detailed || note.brief : note.brief || note.detailed;
              return (
                <article className="card note-card" key={note.id}>
                  <div className="note-index">{String(idx + 1).padStart(2, '0')}</div>
                  <div className="note-content">
                    <h3>{note.title}</h3>
                    {note.keyPoints.length > 0 ? (
                      <div className="key-chip-row">
                        {note.keyPoints.map((kp, i) => (
                          <span className="key-chip" key={`${kp}-${i}`}>
                            <span className="key-dot" aria-hidden="true" />
                            {kp}
                          </span>
                        ))}
                      </div>
                    ) : null}
                    <div className="prose">{body || '暂无内容'}</div>
                    <p className="note-foot">AI 整理 · {formatDate(note.createdAt)}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {groups.length > 0 ? (
        <section className="stack-section">
          <div className="stack-head">
            <div>
              <p className="section-kicker">题目知识点</p>
              <h2>{groups.length} 个考点</h2>
            </div>
            <span className="soft-badge"><BookMarked size={13} /> 来自 {set.questions.length} 道题</span>
          </div>
          <div className="kp-list">
            {groups.map((group, idx) => {
              const open = openGroup === group.title;
              const body = summaryMode === 'detailed' ? group.detailed || group.brief : group.brief || group.detailed;
              return (
                <article className={cn('card kp-card', open && 'is-open')} key={group.title}>
                  <div className="kp-head">
                    <span className="kp-number">{String(idx + 1).padStart(2, '0')}</span>
                    <div className="kp-head-main">
                      <h3>{group.title}</h3>
                      <span className="kp-count">{group.questions.length} 道相关题目</span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn-sm"
                      onClick={() => onPracticeIds(group.questions.map((q) => q.id), group.title)}
                      title="练习这组题目"
                      aria-label={`练习 ${group.title}`}
                    >
                      <Play size={16} />
                    </button>
                  </div>
                  {group.keyPoints.length > 0 ? (
                    <div className="key-chip-row">
                      {group.keyPoints.map((kp, i) => (
                        <span className="key-chip" key={`${kp}-${i}`}>
                          <span className="key-dot" aria-hidden="true" />
                          {kp}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  <div className="prose">{body || '暂无该知识点的总结。'}</div>
                  <button
                    type="button"
                    className="kp-expand"
                    onClick={() => setOpenGroup(open ? null : group.title)}
                    aria-expanded={open}
                  >
                    <span>关联题目</span>
                    <span className="kp-expand-count">{group.questions.length}</span>
                    {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </button>
                  {open ? (
                    <div className="kp-questions">
                      {group.questions.map((q) => (
                        <div className="kp-question-row" key={q.id}>
                          <span className={cn('mastery-dot', `mastery-${q.mastery}`)} title={MASTERY_LABEL[q.mastery]} />
                          <div className="kp-question-main">
                            <span className="kp-question-stem">{truncate(q.stem.replace(/\s+/g, ' '), 96)}</span>
                            <span className="kp-question-meta">
                              {typeLabel(q)} · {MASTERY_LABEL[q.mastery]}
                              {q.needsReview ? ' · 待核对' : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="icon-btn icon-btn-sm"
                            onClick={() => onEditQuestion(q.id)}
                            aria-label="编辑题目"
                            title="编辑题目与总结"
                          >
                            <Pencil size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {groups.length === 0 && set.notes.length > 0 ? (
        <p className="home-footnote">
          <Lightbulb size={14} />
          还没有题目。可以回到「资料」按讲义出题，生成后这里会自动按知识点汇总。
        </p>
      ) : null}
    </div>
  );
}
