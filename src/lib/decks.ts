import type { Mastery, Question, QuestionType, StudySet } from '../types';

export const TYPE_LABEL: Record<QuestionType, string> = {
  mcq: '选择题',
  judge: '判断题',
  fill: '填空题',
  short: '简答题'
};

export const TYPE_ORDER: QuestionType[] = ['mcq', 'judge', 'fill', 'short'];

export const MASTERY_LABEL: Record<Mastery, string> = {
  new: '未学习',
  unfamiliar: '未掌握',
  fuzzy: '模糊',
  mastered: '已掌握'
};

export const DIFFICULTY_LABEL: Record<string, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
};

export function typeLabel(q: Pick<Question, 'type' | 'multiple'>): string {
  if (q.type === 'mcq') return q.multiple ? '多选题' : '选择题';
  return TYPE_LABEL[q.type];
}

export function isObjective(q: Pick<Question, 'type'>): boolean {
  return q.type === 'mcq' || q.type === 'judge';
}

export function isWrong(q: Question): boolean {
  return q.wrongCount > 0 && q.mastery !== 'mastered';
}

/** null means self-assessed / no objective truth available. */
export function judgeSelection(q: Question, selected: string[]): boolean | null {
  if (!isObjective(q) || !q.answer) return null;
  if (q.type === 'judge') return selected[0] === q.answer;
  const wanted = q.answer.replace(/[^A-H]/g, '').split('').sort().join('');
  if (!wanted) return null;
  const got = selected.map((s) => s.toUpperCase()).sort().join('');
  return wanted === got;
}

export function normalizeSelection(q: Question, selected: string[]): string {
  if (!isObjective(q) || !q.answer) return '未作答';
  const got = selected.join(q.type === 'judge' ? '' : '');
  return got || '未作答';
}

export interface MasteryStats {
  total: number;
  mastered: number;
  fuzzy: number;
  unfamiliar: number;
  new: number;
  due: number;
  wrong: number;
  byType: Record<QuestionType, { total: number; mastered: number }>;
}

export function getStats(questions: Question[]): MasteryStats {
  const stats: MasteryStats = {
    total: questions.length,
    mastered: 0,
    fuzzy: 0,
    unfamiliar: 0,
    new: 0,
    due: 0,
    wrong: 0,
    byType: {
      mcq: { total: 0, mastered: 0 },
      judge: { total: 0, mastered: 0 },
      fill: { total: 0, mastered: 0 },
      short: { total: 0, mastered: 0 }
    }
  };
  for (const q of questions) {
    stats.byType[q.type].total += 1;
    if (q.mastery === 'mastered') {
      stats.mastered += 1;
      stats.byType[q.type].mastered += 1;
    } else {
      stats[q.mastery] += 1;
    }
    if (q.mastery !== 'mastered') stats.due += 1;
    if (isWrong(q)) stats.wrong += 1;
  }
  return stats;
}

export type DeckFilter = 'due' | 'all' | 'wrong';

const MASTERY_WEIGHT: Record<Mastery, number> = {
  unfamiliar: 0,
  fuzzy: 1,
  new: 2,
  mastered: 3
};

export function buildDeck(questions: Question[], filter: DeckFilter): Question[] {
  let pool = questions;
  if (filter === 'due') pool = questions.filter((q) => q.mastery !== 'mastered');
  else if (filter === 'wrong') pool = questions.filter(isWrong);
  return [...pool].sort((a, b) => {
    if (filter !== 'all') {
      const w = MASTERY_WEIGHT[a.mastery] - MASTERY_WEIGHT[b.mastery];
      if (w !== 0) return w;
      const la = a.lastReviewedAt ?? 0;
      const lb = b.lastReviewedAt ?? 0;
      if (la !== lb) return la - lb;
    }
    return a.createdAt - b.createdAt;
  });
}

export function applyRating(q: Question, rating: Mastery, objectiveCorrect: boolean | null): Question {
  return {
    ...q,
    mastery: rating,
    timesReviewed: q.timesReviewed + 1,
    lastReviewedAt: Date.now(),
    correctCount: q.correctCount + (objectiveCorrect === true ? 1 : 0),
    wrongCount: q.wrongCount + (objectiveCorrect === false ? 1 : 0)
  };
}

export function countByType(questions: Question[]): Record<QuestionType, number> {
  const counts: Record<QuestionType, number> = { mcq: 0, judge: 0, fill: 0, short: 0 };
  for (const q of questions) counts[q.type] += 1;
  return counts;
}

export function setDisplayTitle(set: StudySet): string {
  return set.title.trim() || '未命名资料集';
}
