import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ListChecks, Play, RotateCcw, Search, X } from 'lucide-react';
import type { StudySet } from '../../types';
import { DIFFICULTY_LABEL, MASTERY_LABEL } from '../../lib/decks';
import { cn } from '../../lib/utils';
import {
  DEFAULT_QUESTION_FILTERS,
  MASTERY_FILTER_OPTIONS,
  TYPE_FILTER_OPTIONS,
  filterQuestions,
  groupQuestionsByKnowledgePoint,
  listKnowledgePoints,
  masteryCounts,
  questionTypeLabel,
  sanitizeFilters,
  typeCounts,
  type MasteryFilter,
  type QuestionFilters,
  type TypeFilter
} from './filters';

interface Props {
  set: StudySet;
  onStartReview: (ids: string[], title: string) => void;
  onOpenLibrary: () => void;
}

export function QuestionBankPage({ set, onStartReview, onOpenLibrary }: Props) {
  const [filters, setFilters] = useState<QuestionFilters>({ ...DEFAULT_QUESTION_FILTERS });
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  const knowledgePoints = useMemo(() => listKnowledgePoints(set.questions), [set.questions]);

  // Keep filter and selection valid when questions are added, removed or renamed.
  useEffect(() => {
    setFilters((prev) => {
      const next = sanitizeFilters(prev);
      if (next.knowledgePoint !== 'all' && !knowledgePoints.includes(next.knowledgePoint)) {
        next.knowledgePoint = 'all';
      }
      const same =
        next.mastery === prev.mastery &&
        next.type === prev.type &&
        next.knowledgePoint === prev.knowledgePoint &&
        next.query === prev.query;
      return same ? prev : next;
    });
  }, [knowledgePoints]);

  useEffect(() => {
    const existing = new Set(set.questions.map((q) => q.id));
    setSelectedIds((prev) => {
      if (!prev.size) return prev;
      const next = new Set(Array.from(prev).filter((id) => existing.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [set.questions]);

  const safeFilters = useMemo(() => {
    const next = sanitizeFilters(filters);
    if (next.knowledgePoint !== 'all' && !knowledgePoints.includes(next.knowledgePoint)) next.knowledgePoint = 'all';
    return next;
  }, [filters, knowledgePoints]);

  const filtered = useMemo(() => filterQuestions(set.questions, safeFilters), [set.questions, safeFilters]);
  const groups = useMemo(() => groupQuestionsByKnowledgePoint(filtered), [filtered]);
  const mCounts = useMemo(() => masteryCounts(set.questions, safeFilters), [set.questions, safeFilters]);
  const tCounts = useMemo(() => typeCounts(set.questions, safeFilters), [set.questions, safeFilters]);

  const selectedCount = selectedIds.size;
  const allFilteredSelected = filtered.length > 0 && filtered.every((q) => selectedIds.has(q.id));
  const startCount = selectedCount > 0 ? selectedCount : filtered.length;
  const hasActiveFilters =
    safeFilters.mastery !== 'all' ||
    safeFilters.type !== 'all' ||
    safeFilters.knowledgePoint !== 'all' ||
    safeFilters.query.trim().length > 0;

  const updateFilters = (patch: Partial<QuestionFilters>) => {
    setFilters((prev) => sanitizeFilters({ ...prev, ...patch }));
  };

  const resetFilters = () => setFilters({ ...DEFAULT_QUESTION_FILTERS });

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (!filtered.length) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        for (const q of filtered) next.delete(q.id);
      } else {
        for (const q of filtered) next.add(q.id);
      }
      return next;
    });
  };

  const toggleGroup = (title: string) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  };

  const startReview = () => {
    const ids =
      selectedCount > 0
        ? set.questions.filter((q) => selectedIds.has(q.id)).map((q) => q.id)
        : filtered.map((q) => q.id);
    if (!ids.length) return;
    const title =
      selectedCount > 0 ? `自选题目 · ${ids.length} 题` : hasActiveFilters ? `筛选题目 · ${ids.length} 题` : `题库练习 · ${ids.length} 题`;
    onStartReview(ids, title);
  };

  return (
    <div className={cn('page bank-page', set.questions.length > 0 && 'has-actionbar')}>
      <header className="page-head">
        <div>
          <p className="eyebrow">题库</p>
          <h1>按自己的节奏复习</h1>
          <p className="page-sub">
            {set.title} · 共 {set.questions.length} 题，可按知识点、题型和掌握程度挑选
          </p>
        </div>
      </header>

      {set.questions.length === 0 ? (
        <section className="card empty-card">
          <span className="empty-icon">
            <ListChecks size={26} />
          </span>
          <h2>题库还是空的</h2>
          <p>先到「资料」导入讲义并让 AI 出题，或解析已有题库；题目会自动按知识点归类到这里。</p>
          <button type="button" className="btn btn-primary" onClick={onOpenLibrary}>
            去导入资料
          </button>
        </section>
      ) : (
        <>
          <section className="card bank-controls" aria-label="筛选题目">
            <div className="bank-search-row">
              <div className="bank-search">
                <Search size={17} className="bank-search-icon" aria-hidden="true" />
                <input
                  className="input bank-search-input"
                  value={safeFilters.query}
                  onChange={(e) => updateFilters({ query: e.target.value })}
                  placeholder="搜索题干、选项或知识点"
                  aria-label="搜索题目"
                  autoComplete="off"
                  spellCheck={false}
                />
                {safeFilters.query ? (
                  <button
                    type="button"
                    className="bank-search-clear"
                    onClick={() => updateFilters({ query: '' })}
                    aria-label="清空搜索"
                  >
                    <X size={15} />
                  </button>
                ) : null}
              </div>
              <select
                className="select bank-kp-select"
                value={safeFilters.knowledgePoint}
                onChange={(e) => updateFilters({ knowledgePoint: e.target.value })}
                aria-label="按知识点筛选"
              >
                <option value="all">全部知识点（{knowledgePoints.length}）</option>
                {knowledgePoints.map((kp) => (
                  <option key={kp} value={kp}>
                    {kp}
                  </option>
                ))}
              </select>
            </div>

            <div className="bank-filter-scroll" role="group" aria-label="按掌握程度筛选">
              {MASTERY_FILTER_OPTIONS.map((opt) => {
                const active = safeFilters.mastery === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={cn('bank-chip', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => updateFilters({ mastery: opt.value as MasteryFilter })}
                  >
                    {opt.label}
                    <span className="bank-chip-count">{mCounts[opt.value]}</span>
                  </button>
                );
              })}
            </div>

            <div className="bank-filter-scroll bank-type-scroll" role="group" aria-label="按题型筛选">
              {TYPE_FILTER_OPTIONS.map((opt) => {
                const active = safeFilters.type === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={cn('bank-chip bank-chip-type', active && 'is-active')}
                    aria-pressed={active}
                    onClick={() => updateFilters({ type: opt.value as TypeFilter })}
                  >
                    {opt.label}
                    <span className="bank-chip-count">{tCounts[opt.value]}</span>
                  </button>
                );
              })}
            </div>

            <div className="bank-result-line">
              <span>
                筛选出 <strong>{filtered.length}</strong> 题
                {hasActiveFilters ? ' · 已应用筛选' : ''}
              </span>
              {hasActiveFilters ? (
                <button type="button" className="text-btn" onClick={resetFilters}>
                  <RotateCcw size={14} />
                  重置筛选
                </button>
              ) : null}
            </div>
          </section>

          {groups.length === 0 ? (
            <section className="card bank-empty">
              <span className="empty-icon">
                <Search size={24} />
              </span>
              <h3>没有符合条件的题目</h3>
              <p>换一个关键词，或清除筛选条件后再看看。</p>
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                清除筛选
              </button>
            </section>
          ) : (
            <div className="bank-groups">
              {groups.map((group) => {
                const collapsed = collapsedGroups.has(group.title);
                const groupSelected = group.questions.filter((q) => selectedIds.has(q.id)).length;
                return (
                  <section className="card bank-group" key={group.title}>
                    <button
                      type="button"
                      className="bank-group-head"
                      onClick={() => toggleGroup(group.title)}
                      aria-expanded={!collapsed}
                    >
                      <span className="bank-group-title">{group.title}</span>
                      <span className="bank-group-meta">
                        {group.questions.length} 题{groupSelected > 0 ? ` · 已选 ${groupSelected}` : ''}
                      </span>
                      <ChevronDown size={17} className={cn('bank-group-chevron', collapsed && 'is-collapsed')} />
                    </button>

                    {!collapsed ? (
                      <div className="bank-rows">
                        {group.questions.map((q) => {
                          const checked = selectedIds.has(q.id);
                          return (
                            <button
                              key={q.id}
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              className={cn('bank-row', checked && 'is-selected')}
                              onClick={() => toggleSelected(q.id)}
                            >
                              <span className={cn('bank-check', checked && 'is-checked')} aria-hidden="true">
                                {checked ? <Check size={14} strokeWidth={2.8} /> : null}
                              </span>
                              <span className="bank-row-main">
                                <span className="bank-row-top">
                                  <span className={`type-pill type-pill-${q.type}`}>{questionTypeLabel(q)}</span>
                                  {q.difficulty ? <span className="soft-tag">{DIFFICULTY_LABEL[q.difficulty]}</span> : null}
                                  {q.needsReview ? <span className="soft-tag soft-tag-warn">待核对</span> : null}
                                  <span className="bank-row-state">
                                    <span className={`mastery-dot mastery-${q.mastery}`} aria-hidden="true" />
                                    {MASTERY_LABEL[q.mastery]}
                                  </span>
                                </span>
                                <span className="bank-row-stem">{q.stem}</span>
                                {q.wrongCount > 0 || q.timesReviewed > 0 ? (
                                  <span className="bank-row-meta">
                                    {q.timesReviewed > 0 ? `复习 ${q.timesReviewed} 次` : ''}
                                    {q.wrongCount > 0 ? `${q.timesReviewed > 0 ? ' · ' : ''}答错 ${q.wrongCount} 次` : ''}
                                    {q.correctCount > 0 ? ` · 答对 ${q.correctCount} 次` : ''}
                                  </span>
                                ) : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          )}

          <div className="bank-actionbar" role="region" aria-label="开始复习">
            <div className="bank-actionbar-inner">
              <div className="bank-action-info">
                <strong>{selectedCount > 0 ? `已选 ${selectedCount} 题` : `当前筛选 ${filtered.length} 题`}</strong>
                <span>{selectedCount > 0 ? '只复习勾选的题目' : '未勾选时默认复习当前筛选结果'}</span>
              </div>
              <div className="bank-action-buttons">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm bank-select-all"
                  onClick={toggleSelectAllFiltered}
                  disabled={filtered.length === 0}
                >
                  {allFilteredSelected ? '取消全选' : '全选当前'}
                </button>
                {selectedCount > 0 ? (
                  <button type="button" className="text-btn bank-clear-selected" onClick={() => setSelectedIds(new Set())}>
                    清空
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-primary bank-start-btn"
                  onClick={startReview}
                  disabled={startCount === 0}
                >
                  <Play size={16} />
                  开始复习{startCount > 0 ? ` · ${startCount}` : ''}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
