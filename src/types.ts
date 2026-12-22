export type QuestionType = 'mcq' | 'judge' | 'fill' | 'short';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Mastery = 'new' | 'unfamiliar' | 'fuzzy' | 'mastered';
export type ProviderId = 'deepseek' | 'openai' | 'custom';

export interface QuestionOption {
  label: string;
  text: string;
}

export interface Question {
  id: string;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  multiple?: boolean;
  answer: string;
  explanation: string;
  knowledgePoint: string;
  detailedSummary: string;
  briefSummary: string;
  keyPoints: string[];
  difficulty?: Difficulty;
  source: 'imported' | 'generated';
  needsReview?: boolean;
  mastery: Mastery;
  timesReviewed: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt?: number;
  createdAt: number;
}

export interface SourceDoc {
  id: string;
  name: string;
  ext: string;
  size: number;
  addedAt: number;
  text: string;
  chars: number;
  pages?: number;
  kind: 'file' | 'text';
}

export interface KnowledgeNote {
  id: string;
  title: string;
  detailed: string;
  brief: string;
  keyPoints: string[];
  createdAt: number;
}

export type ReviewSource = 'due' | 'all' | 'wrong' | 'custom' | 'knowledge' | 'retry';

export interface ReviewResult {
  rating: Mastery;
  correct: boolean | null;
}

/**
 * Progress of the current review round. Stored on the StudySet so it survives
 * reloads and syncs across devices together with the set's learning record.
 */
export interface ActiveReviewSession {
  id: string;
  title: string;
  source: ReviewSource;
  questionIds: string[];
  /** Index of the current card; equals questionIds.length when the round is finished. */
  index: number;
  results: Record<string, ReviewResult>;
  /** True after the user explicitly leaves the round; false while actively reviewing. */
  paused: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StudySet {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  sources: SourceDoc[];
  questions: Question[];
  notes: KnowledgeNote[];
  /** Unfinished or recently finished review round. Optional for backwards compatibility. */
  reviewSession?: ActiveReviewSession;
}

export interface ApiSettings {
  provider: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  /** Local timestamp used for last-write-wins sync with the account settings. */
  updatedAt?: number;
}

export interface AuthUser {
  id: string;
  username: string;
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudStudyData {
  sets: StudySet[];
  tombstones: Record<string, number>;
}

export interface GenerationOptions {
  difficulty: Difficulty;
  mcq: number;
  judge: number;
  fill: number;
  short: number;
}

export interface TaskState {
  kind: 'parse' | 'generate' | 'notes';
  label: string;
  detail: string;
  progress: number | null;
  setId: string;
}

export type ExportRange =
  | 'all'
  | 'choice'
  | 'fillshort'
  | 'mcq'
  | 'judge'
  | 'fill'
  | 'short'
  | 'wrong'
  | 'unmastered'
  | 'notes';

export interface ExportOptions {
  formats: { word: boolean; pdf: boolean };
  range: ExportRange;
  include: {
    question: boolean;
    answer: boolean;
    explanation: boolean;
    detailed: boolean;
    brief: boolean;
    keyPoints: boolean;
  };
}

export type ToastTone = 'info' | 'success' | 'error';

export type AppRoute = 'home' | 'bank' | 'library' | 'knowledge' | 'settings';
