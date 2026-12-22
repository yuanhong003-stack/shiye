import type { Mastery, Question, QuestionType } from '../../types';
import { MASTERY_LABEL, TYPE_LABEL, isWrong, typeLabel } from '../../lib/decks';

export type MasteryFilter = 'all' | 'due' | 'new' | 'fuzzy' | 'unfamiliar' | 'wrong' | 'mastered';
export type TypeFilter = 'all' | QuestionType;

export interface QuestionFilters {
  mastery: MasteryFilter;
  type: TypeFilter;
  knowledgePoint: string;
  query: string;
}

export interface QuestionGroup {
  title: string;
  questions: Question[];
}

export const DEFAULT_QUESTION_FILTERS: QuestionFilters = {
  mastery: 'all',
  type: 'all',
  knowledgePoint: 'all',
  query: ''
};

export const MASTERY_FILTER_OPTIONS: Array<{ value: MasteryFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'due', label: '待巩固' },
  { value: 'new', label: '新题' },
  { value: 'fuzzy', label: '模糊' },
  { value: 'unfamiliar', label: '未掌握' },
  { value: 'wrong', label: '错题' },
  { value: 'mastered', label: '已掌握' }
];

export const TYPE_FILTER_OPTIONS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: '全部题型' },
  { value: 'mcq', label: TYPE_LABEL.mcq },
  { value: 'judge', label: TYPE_LABEL.judge },
  { value: 'fill', label: TYPE_LABEL.fill },
  { value: 'short', label: TYPE_LABEL.short }
];

const MASTERY_FILTER_SET = new Set<MasteryFilter>(MASTERY_FILTER_OPTIONS.map((o) => o.value));
const TYPE_FILTER_SET = new Set<TypeFilter>(TYPE_FILTER_OPTIONS.map((o) => o.value));

export function masteryMatches(question: Question, filter: MasteryFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'due':
      return question.mastery !== 'mastered';
    case 'new':
      return question.mastery === 'new';
    case 'fuzzy':
      return question.mastery === 'fuzzy';
    case 'unfamiliar':
      return question.mastery === 'unfamiliar';
    case 'wrong':
      return isWrong(question);
    case 'mastered':
      return question.mastery === 'mastered';
    default:
      return true;
  }
}

export function typeMatches(question: Question, filter: TypeFilter): boolean {
  return filter === 'all' || question.type === filter;
}

export function knowledgePointMatches(question: Question, knowledgePoint: string): boolean {
  if (knowledgePoint === 'all') return true;
  return (question.knowledgePoint.trim() || '未分类知识点') === knowledgePoint;
}

export function queryMatches(question: Question, query: string): boolean {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return true;
  const haystack = [
    question.stem,
    question.knowledgePoint,
    question.options.map((o) => o.text).join(' '),
    question.answer
  ]
    .join('\n')
    .toLowerCase();
  return haystack.includes(keyword);
}

export function sanitizeFilters(filters: QuestionFilters): QuestionFilters {
  return {
    mastery: MASTERY_FILTER_SET.has(filters.mastery) ? filters.mastery : 'all',
    type: TYPE_FILTER_SET.has(filters.type) ? filters.type : 'all',
    knowledgePoint: filters.knowledgePoint.trim() || 'all',
    query: filters.query
  };
}

function matchesBase(question: Question, filters: QuestionFilters, skip?: 'mastery' | 'type'): boolean {
  if (skip !== 'mastery' && !masteryMatches(question, filters.mastery)) return false;
  if (skip !== 'type' && !typeMatches(question, filters.type)) return false;
  if (!knowledgePointMatches(question, filters.knowledgePoint)) return false;
  if (!queryMatches(question, filters.query)) return false;
  return true;
}

export function filterQuestions(questions: Question[], rawFilters: QuestionFilters): Question[] {
  const filters = sanitizeFilters(rawFilters);
  return questions.filter((q) => matchesBase(q, filters));
}

/** Counts for mastery chips, respecting the other active filters. */
export function masteryCounts(questions: Question[], rawFilters: QuestionFilters): Record<MasteryFilter, number> {
  const filters = sanitizeFilters(rawFilters);
  const counts = Object.fromEntries(MASTERY_FILTER_OPTIONS.map((o) => [o.value, 0])) as Record<MasteryFilter, number>;
  for (const q of questions) {
    if (!matchesBase(q, filters, 'mastery')) continue;
    for (const option of MASTERY_FILTER_OPTIONS) {
      if (masteryMatches(q, option.value)) counts[option.value] += 1;
    }
  }
  return counts;
}

/** Counts for type chips, respecting the other active filters. */
export function typeCounts(questions: Question[], rawFilters: QuestionFilters): Record<TypeFilter, number> {
  const filters = sanitizeFilters(rawFilters);
  const counts = Object.fromEntries(TYPE_FILTER_OPTIONS.map((o) => [o.value, 0])) as Record<TypeFilter, number>;
  for (const q of questions) {
    if (!matchesBase(q, filters, 'type')) continue;
    counts.all += 1;
    counts[q.type] += 1;
  }
  return counts;
}

/** Unique knowledge points, most frequent first (then locale order). */
export function listKnowledgePoints(questions: Question[]): string[] {
  const counts = new Map<string, number>();
  for (const q of questions) {
    const title = q.knowledgePoint.trim() || '未分类知识点';
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([title]) => title);
}

/** Group questions by knowledge point, keeping the original order inside each group. */
export function groupQuestionsByKnowledgePoint(questions: Question[]): QuestionGroup[] {
  const groups = new Map<string, Question[]>();
  for (const q of questions) {
    const title = q.knowledgePoint.trim() || '未分类知识点';
    const list = groups.get(title);
    if (list) list.push(q);
    else groups.set(title, [q]);
  }
  return Array.from(groups.entries()).map(([title, items]) => ({ title, questions: items }));
}

export function masteryLabel(mastery: Mastery): string {
  return MASTERY_LABEL[mastery];
}

export function questionTypeLabel(question: Question): string {
  return typeLabel(question);
}
