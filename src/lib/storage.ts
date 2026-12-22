import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ApiSettings, KnowledgeNote, Question, QuestionOption, SourceDoc, StudySet } from '../types';
import { hydrateReviewSession } from '../features/review/session';
import { cleanText, uid } from './utils';

interface ShiyeDB extends DBSchema {
  sets: { key: string; value: StudySet };
}

let dbPromise: Promise<IDBPDatabase<ShiyeDB>> | null = null;

function getDB(): Promise<IDBPDatabase<ShiyeDB>> {
  if (!dbPromise) {
    dbPromise = openDB<ShiyeDB>('shiye-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('sets')) {
          db.createObjectStore('sets', { keyPath: 'id' });
        }
      }
    });
  }
  return dbPromise;
}

export const PROVIDER_PRESETS: Record<ApiSettings['provider'], { label: string; baseUrl: string; model: string; hint: string }> = {
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    model: 'deepseek-chat',
    hint: '默认推荐。DeepSeek 官方接口支持浏览器直接调用。'
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    hint: '需要你的 OpenAI API Key；可选任意具有相同接口格式的地址。'
  },
  custom: {
    label: '自定义',
    baseUrl: '',
    model: '',
    hint: '任意 OpenAI 兼容接口（如通义、Kimi、硅基流动、本地网关等）。'
  }
};

export const DEFAULT_API_SETTINGS: ApiSettings = {
  provider: 'deepseek',
  baseUrl: PROVIDER_PRESETS.deepseek.baseUrl,
  apiKey: '',
  model: PROVIDER_PRESETS.deepseek.model
};

const API_KEY = 'shiye.api.v1';
const CURRENT_SET_KEY = 'shiye.currentSet.v1';
const SUMMARY_MODE_KEY = 'shiye.summaryMode.v1';
const TOMBSTONES_KEY = 'shiye.tombstones.v1';
const AUTH_PROMPT_KEY = 'shiye.authPromptDismissed.v1';

export function loadApiSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(API_KEY);
    if (!raw) return { ...DEFAULT_API_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ApiSettings>;
    const provider = parsed.provider === 'openai' || parsed.provider === 'custom' || parsed.provider === 'deepseek'
      ? parsed.provider
      : 'deepseek';
    const preset = PROVIDER_PRESETS[provider];
    return {
      provider,
      baseUrl: typeof parsed.baseUrl === 'string' ? parsed.baseUrl : preset.baseUrl,
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      model: typeof parsed.model === 'string' ? parsed.model : preset.model,
      updatedAt: typeof parsed.updatedAt === 'number' && Number.isFinite(parsed.updatedAt) ? parsed.updatedAt : undefined
    };
  } catch {
    return { ...DEFAULT_API_SETTINGS };
  }
}

export function saveApiSettings(settings: ApiSettings, stamp = Date.now()): ApiSettings {
  const next: ApiSettings = { ...settings, updatedAt: stamp };
  try {
    localStorage.setItem(API_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

/** Used after logout: removes the synced API settings from this device. */
export function clearApiSettingsLocal(): void {
  try {
    localStorage.removeItem(API_KEY);
  } catch {
    // ignore
  }
}

export function loadTombstones(): Record<string, number> {
  try {
    const raw = localStorage.getItem(TOMBSTONES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (id && typeof value === 'number' && Number.isFinite(value) && value > 0) out[id] = value;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveTombstones(tombstones: Record<string, number>): void {
  try {
    if (Object.keys(tombstones).length) localStorage.setItem(TOMBSTONES_KEY, JSON.stringify(tombstones));
    else localStorage.removeItem(TOMBSTONES_KEY);
  } catch {
    // ignore quota errors
  }
}

export function loadAuthPromptDismissed(): boolean {
  try {
    return localStorage.getItem(AUTH_PROMPT_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveAuthPromptDismissed(): void {
  try {
    localStorage.setItem(AUTH_PROMPT_KEY, '1');
  } catch {
    // ignore
  }
}

export function loadCurrentSetId(): string | null {
  try {
    return localStorage.getItem(CURRENT_SET_KEY);
  } catch {
    return null;
  }
}

export function saveCurrentSetId(id: string | null): void {
  try {
    if (id) localStorage.setItem(CURRENT_SET_KEY, id);
    else localStorage.removeItem(CURRENT_SET_KEY);
  } catch {
    // ignore
  }
}

export function loadSummaryMode(): 'detailed' | 'brief' {
  try {
    return localStorage.getItem(SUMMARY_MODE_KEY) === 'brief' ? 'brief' : 'detailed';
  } catch {
    return 'detailed';
  }
}

export function saveSummaryMode(mode: 'detailed' | 'brief'): void {
  try {
    localStorage.setItem(SUMMARY_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function createEmptySet(title = '我的复习'): StudySet {
  const now = Date.now();
  return {
    id: uid('set'),
    title,
    createdAt: now,
    updatedAt: now,
    sources: [],
    questions: [],
    notes: []
  };
}

function hydrateOption(raw: unknown, index: number): QuestionOption | null {
  if (typeof raw === 'string') {
    return { label: String.fromCharCode(65 + index), text: raw };
  }
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    return {
      label: String(o.label ?? String.fromCharCode(65 + index)),
      text: String(o.text ?? '')
    };
  }
  return null;
}

function hydrateQuestion(raw: unknown): Question | null {
  if (!raw || typeof raw !== 'object') return null;
  const q = raw as Record<string, unknown>;
  if (typeof q.stem !== 'string' || !q.stem.trim()) return null;
  const type = q.type === 'mcq' || q.type === 'judge' || q.type === 'fill' || q.type === 'short' ? q.type : 'short';
  const options = Array.isArray(q.options)
    ? q.options.map(hydrateOption).filter((o): o is QuestionOption => Boolean(o))
    : [];
  return {
    id: typeof q.id === 'string' && q.id ? q.id : uid('q'),
    type,
    stem: q.stem,
    options,
    multiple: Boolean(q.multiple),
    answer: typeof q.answer === 'string' ? q.answer : '',
    explanation: typeof q.explanation === 'string' ? q.explanation : '',
    knowledgePoint: typeof q.knowledgePoint === 'string' ? q.knowledgePoint : '未分类知识点',
    detailedSummary: typeof q.detailedSummary === 'string' ? q.detailedSummary : '',
    briefSummary: typeof q.briefSummary === 'string' ? q.briefSummary : '',
    keyPoints: Array.isArray(q.keyPoints) ? q.keyPoints.map(String).filter(Boolean) : [],
    difficulty: q.difficulty === 'easy' || q.difficulty === 'medium' || q.difficulty === 'hard' ? q.difficulty : undefined,
    source: q.source === 'imported' ? 'imported' : 'generated',
    needsReview: Boolean(q.needsReview),
    mastery: q.mastery === 'unfamiliar' || q.mastery === 'fuzzy' || q.mastery === 'mastered' ? q.mastery : 'new',
    timesReviewed: typeof q.timesReviewed === 'number' ? q.timesReviewed : 0,
    correctCount: typeof q.correctCount === 'number' ? q.correctCount : 0,
    wrongCount: typeof q.wrongCount === 'number' ? q.wrongCount : 0,
    lastReviewedAt: typeof q.lastReviewedAt === 'number' ? q.lastReviewedAt : undefined,
    createdAt: typeof q.createdAt === 'number' ? q.createdAt : Date.now()
  };
}

function hydrateSource(raw: unknown): SourceDoc | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.name !== 'string' || typeof s.text !== 'string') return null;
  return {
    id: typeof s.id === 'string' ? s.id : uid('src'),
    name: s.name,
    ext: typeof s.ext === 'string' ? s.ext : '',
    size: typeof s.size === 'number' ? s.size : 0,
    addedAt: typeof s.addedAt === 'number' ? s.addedAt : Date.now(),
    text: s.text,
    chars: typeof s.chars === 'number' ? s.chars : s.text.length,
    pages: typeof s.pages === 'number' ? s.pages : undefined,
    kind: s.kind === 'text' ? 'text' : 'file'
  };
}

function hydrateNote(raw: unknown): KnowledgeNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const n = raw as Record<string, unknown>;
  if (typeof n.title !== 'string' || !n.title.trim()) return null;
  return {
    id: typeof n.id === 'string' ? n.id : uid('note'),
    title: n.title,
    detailed: typeof n.detailed === 'string' ? n.detailed : '',
    brief: typeof n.brief === 'string' ? n.brief : '',
    keyPoints: Array.isArray(n.keyPoints) ? n.keyPoints.map(String).filter(Boolean) : [],
    createdAt: typeof n.createdAt === 'number' ? n.createdAt : Date.now()
  };
}

export function hydrateSet(raw: unknown): StudySet | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.title !== 'string' || !Array.isArray(s.questions)) return null;
  const now = Date.now();
  return {
    id: typeof s.id === 'string' && s.id ? s.id : uid('set'),
    title: s.title.trim() || '未命名资料集',
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : now,
    updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : now,
    sources: Array.isArray(s.sources) ? s.sources.map(hydrateSource).filter((x): x is SourceDoc => Boolean(x)) : [],
    questions: s.questions.map(hydrateQuestion).filter((x): x is Question => Boolean(x)),
    notes: Array.isArray(s.notes) ? s.notes.map(hydrateNote).filter((x): x is KnowledgeNote => Boolean(x)) : [],
    reviewSession: hydrateReviewSession(s.reviewSession)
  };
}

export async function loadAllSets(): Promise<StudySet[]> {
  const db = await getDB();
  const all = await db.getAll('sets');
  return all
    .map(hydrateSet)
    .filter((x): x is StudySet => Boolean(x))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveSet(set: StudySet): Promise<void> {
  const db = await getDB();
  await db.put('sets', set);
}

export async function removeSet(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('sets', id);
}

export function exportAllData(sets: StudySet[]): string {
  return JSON.stringify(
    {
      app: 'shiye',
      version: 1,
      exportedAt: new Date().toISOString(),
      note: '此文件不包含 API Key。',
      sets
    },
    null,
    2
  );
}

export function parseImportedData(raw: string): StudySet[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('文件不是有效的 JSON。');
  }
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { sets?: unknown }).sets)
      ? (parsed as { sets: unknown[] }).sets
      : null;
  if (!list) throw new Error('没有找到可导入的资料集。');
  const sets = list.map(hydrateSet).filter((x): x is StudySet => Boolean(x));
  if (!sets.length) throw new Error('文件中没有有效的资料集。');
  return sets;
}

export function makeSourceFromText(name: string, text: string): SourceDoc {
  const clean = cleanText(text);
  return {
    id: uid('src'),
    name: name.trim() || '粘贴的讲义',
    ext: 'txt',
    size: new Blob([clean]).size,
    addedAt: Date.now(),
    text: clean,
    chars: clean.length,
    kind: 'text'
  };
}
