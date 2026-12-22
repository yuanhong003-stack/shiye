import type { ActiveReviewSession, Mastery, ReviewResult, ReviewSource, StudySet } from '../../types';
import { uid } from '../../lib/utils';

const REVIEW_SOURCES: ReviewSource[] = ['due', 'all', 'wrong', 'custom', 'knowledge', 'retry'];

export interface ReviewSummary {
  total: number;
  answered: number;
  mastered: number;
  fuzzy: number;
  unfamiliar: number;
  correct: number;
  wrong: number;
  objectiveAttempts: number;
  unfamiliarIds: string[];
}

export function createReviewSession(input: {
  title: string;
  source: ReviewSource;
  questionIds: string[];
  now?: number;
}): ActiveReviewSession {
  const now = input.now ?? Date.now();
  return {
    id: uid('rev'),
    title: input.title.trim() || '复习',
    source: input.source,
    questionIds: Array.from(new Set(input.questionIds)),
    index: 0,
    results: {},
    paused: false,
    createdAt: now,
    updatedAt: now
  };
}

/** Rebuild a persisted session defensively (IndexedDB, cloud JSON, imported backups). */
export function hydrateReviewSession(raw: unknown): ActiveReviewSession | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.questionIds)) return undefined;

  const questionIds = Array.from(
    new Set(r.questionIds.filter((id): id is string => typeof id === 'string' && id.length > 0))
  );
  if (!questionIds.length) return undefined;
  const validIds = new Set(questionIds);

  const results: Record<string, ReviewResult> = {};
  if (r.results && typeof r.results === 'object' && !Array.isArray(r.results)) {
    for (const [questionId, value] of Object.entries(r.results as Record<string, unknown>)) {
      if (!validIds.has(questionId) || !value || typeof value !== 'object') continue;
      const v = value as Record<string, unknown>;
      const rating: Mastery | null =
        v.rating === 'unfamiliar' || v.rating === 'fuzzy' || v.rating === 'mastered' ? v.rating : null;
      if (!rating) continue;
      results[questionId] = { rating, correct: typeof v.correct === 'boolean' ? v.correct : null };
    }
  }

  const createdAt = typeof r.createdAt === 'number' && Number.isFinite(r.createdAt) ? r.createdAt : Date.now();
  const source = REVIEW_SOURCES.includes(r.source as ReviewSource) ? (r.source as ReviewSource) : 'custom';
  const rawIndex = typeof r.index === 'number' && Number.isFinite(r.index) ? Math.floor(r.index) : 0;

  return {
    id: typeof r.id === 'string' && r.id ? r.id : uid('rev'),
    title: typeof r.title === 'string' && r.title.trim() ? r.title : '复习',
    source,
    questionIds,
    index: Math.max(0, Math.min(questionIds.length, rawIndex)),
    results,
    paused: Boolean(r.paused),
    createdAt,
    updatedAt: typeof r.updatedAt === 'number' && Number.isFinite(r.updatedAt) ? r.updatedAt : createdAt
  };
}

export function isSessionFinished(session: ActiveReviewSession): boolean {
  return session.index >= session.questionIds.length;
}

export function currentSessionQuestionId(session: ActiveReviewSession): string | null {
  if (isSessionFinished(session)) return null;
  return session.questionIds[session.index] ?? null;
}

export function sessionProgress(session: ActiveReviewSession): number {
  if (!session.questionIds.length) return 1;
  return Math.min(1, session.index / session.questionIds.length);
}

/** Record the rating for the current card and advance to the next one. */
export function recordSessionResult(
  session: ActiveReviewSession,
  questionId: string,
  rating: Mastery,
  correct: boolean | null,
  now = Date.now()
): ActiveReviewSession {
  if (isSessionFinished(session) || session.questionIds[session.index] !== questionId) return session;
  return {
    ...session,
    results: { ...session.results, [questionId]: { rating, correct } },
    index: session.index + 1,
    paused: false,
    updatedAt: now
  };
}

/** Keep the round resumable after the user leaves the review overlay. */
export function pauseReviewSession(session: ActiveReviewSession, now = Date.now()): ActiveReviewSession {
  if (isSessionFinished(session) || session.paused) return session;
  return { ...session, paused: true, updatedAt: now };
}

export function summarizeReviewSession(session: ActiveReviewSession): ReviewSummary {
  const summary: ReviewSummary = {
    total: session.questionIds.length,
    answered: 0,
    mastered: 0,
    fuzzy: 0,
    unfamiliar: 0,
    correct: 0,
    wrong: 0,
    objectiveAttempts: 0,
    unfamiliarIds: []
  };

  for (const questionId of session.questionIds) {
    const result = session.results[questionId];
    if (!result) continue;
    summary.answered += 1;
    if (result.rating === 'mastered') summary.mastered += 1;
    else if (result.rating === 'fuzzy') summary.fuzzy += 1;
    else if (result.rating === 'unfamiliar') {
      summary.unfamiliar += 1;
      summary.unfamiliarIds.push(questionId);
    }
    if (result.correct === true) summary.correct += 1;
    else if (result.correct === false) summary.wrong += 1;
  }
  summary.objectiveAttempts = summary.correct + summary.wrong;
  return summary;
}

/** Returns an unfinished review round for the Home "继续复习" entry, if any. */
export function getResumableReviewSession(set: StudySet | null | undefined): ActiveReviewSession | null {
  const session = set?.reviewSession;
  if (!session || isSessionFinished(session)) return null;
  return session;
}

/**
 * Drop question ids that no longer exist (deleted locally or by another device)
 * and keep the current position pointing at the same card when possible.
 */
export function reconcileReviewSession(session: ActiveReviewSession, availableQuestionIds: Set<string>): ActiveReviewSession {
  const existing = session.questionIds.filter((id) => availableQuestionIds.has(id));
  if (existing.length === session.questionIds.length) return session;
  const removedBeforeIndex = session.questionIds.slice(0, session.index).filter((id) => !availableQuestionIds.has(id)).length;
  return {
    ...session,
    questionIds: existing,
    index: Math.max(0, Math.min(existing.length, session.index - removedBeforeIndex))
  };
}
