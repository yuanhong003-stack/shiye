import type { Difficulty, KnowledgeNote, Question, QuestionOption, QuestionType } from '../types';
import { cleanText, oneLine, uid } from './utils';

const LABELS = 'ABCDEFGH';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function normalizeType(raw: unknown, options: QuestionOption[], answer: string): QuestionType {
  const t = String(raw ?? '').toLowerCase();
  if (/mcq|choice|select|选择|单选|多选/.test(t)) return 'mcq';
  if (/judge|true|false|判断|对错/.test(t)) return 'judge';
  if (/fill|blank|cloze|填空/.test(t)) return 'fill';
  if (/short|essay|qa|简答|问答|论述|名词解释/.test(t)) return 'short';
  if (options.length >= 2) return 'mcq';
  if (/^(正确|错误|对|错|true|false|t|f)$/i.test(answer.trim())) return 'judge';
  if (/_{2,}|（\s*）|\(\s*\)/.test(String(raw ?? ''))) return 'fill';
  return 'short';
}

function normalizeOptions(raw: unknown): QuestionOption[] {
  const out: QuestionOption[] = [];
  if (!raw) return out;

  if (Array.isArray(raw)) {
    raw.forEach((item, index) => {
      const fallback = LABELS[index] ?? String(index + 1);
      if (typeof item === 'string') {
        const m = item.match(/^\s*([A-Ha-h])[\.、．:：\)）]\s*(.+)$/s);
        if (m) out.push({ label: m[1].toUpperCase(), text: m[2].trim() });
        else out.push({ label: fallback, text: item.trim() });
        return;
      }
      const obj = asRecord(item);
      const label = String(obj.label ?? obj.key ?? obj.name ?? obj.id ?? fallback).trim().toUpperCase().slice(0, 1) || fallback;
      const text = obj.text ?? obj.content ?? obj.value ?? obj.option ?? '';
      if (String(text).trim()) out.push({ label, text: String(text).trim() });
    });
    return dedupeOptions(out);
  }

  if (typeof raw === 'object') {
    for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
      const label = String(key).trim().toUpperCase().slice(0, 1);
      if (String(value ?? '').trim()) out.push({ label: label || LABELS[out.length], text: String(value).trim() });
    }
    return dedupeOptions(out);
  }
  return out;
}

function dedupeOptions(options: QuestionOption[]): QuestionOption[] {
  const seen = new Set<string>();
  const out: QuestionOption[] = [];
  for (const opt of options) {
    let label = opt.label;
    if (seen.has(label)) {
      const idx = LABELS.split('').findIndex((l) => !seen.has(l));
      if (idx < 0) continue;
      label = LABELS[idx];
    }
    seen.add(label);
    out.push({ label, text: opt.text });
  }
  return out;
}

function normalizeLetters(rawAnswer: string, options: QuestionOption[]): string {
  const raw = rawAnswer.trim();
  if (!raw) return '';
  const direct = raw.replace(/[^A-Za-z]/g, '').toUpperCase();
  if (direct && /^[A-H]+$/.test(direct) && !/\s/.test(raw.trim())) {
    // Answers like "ABCD" without separators are ambiguous; still treat as letters only when they match option labels.
    const letters = Array.from(new Set(direct.split(''))).filter((l) => options.some((o) => o.label === l));
    if (letters.length) return letters.sort().join('');
  }
  const leading = raw.match(/^[^A-Za-z]*([A-Ha-h])(?:[\.、．:：\)）\s]|$)/);
  const found = raw.match(/\b([A-Ha-h])\b/g);
  if (leading) {
    const letter = leading[1].toUpperCase();
    if (options.some((o) => o.label === letter)) {
      // Could be a multi-select answer such as "A、C" or "A,C"
      const letters = Array.from(new Set(raw.match(/[A-Ha-h]/g)?.map((c) => c.toUpperCase()) ?? []))
        .filter((l) => options.some((o) => o.label === l));
      if (letters.length > 1 && /^[A-Ha-h](?:\s*[,，、/]\s*[A-Ha-h])+/.test(raw)) return letters.sort().join('');
      return letter;
    }
  }
  if (found) {
    const letters = Array.from(new Set(found.map((s) => s.toUpperCase()))).filter((l) => options.some((o) => o.label === l));
    if (letters.length) return letters.sort().join('');
  }
  // Answer given as option text rather than letter
  for (const opt of options) {
    const normalizedOpt = opt.text.replace(/\s+/g, '');
    if (normalizedOpt && raw.replace(/\s+/g, '').includes(normalizedOpt)) return opt.label;
  }
  return '';
}

function normalizeJudge(rawAnswer: string): string {
  const a = rawAnswer.trim().toLowerCase();
  if (!a) return '';
  if (/^(对|正确|是|真|true|t|yes|y|√|✓|a)$/.test(a) || a.startsWith('正确') || a.startsWith('对')) return '正确';
  if (/^(错|错误|否|假|false|f|no|n|×|✗|x|b)$/.test(a) || a.startsWith('错误') || a.startsWith('错')) return '错误';
  if (a.includes('不正确') || a.includes('错误') || a.includes('false')) return '错误';
  if (a.includes('正确') || a.includes('true')) return '正确';
  return '';
}

function normalizeKeyPoints(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => oneLine(x)).filter(Boolean).slice(0, 10);
  }
  if (typeof raw === 'string') {
    return raw
      .split(/[\n；;]+/)
      .map((x) => oneLine(x))
      .filter(Boolean)
      .slice(0, 10);
  }
  return [];
}

function pickString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return cleanText(val);
  }
  return '';
}

function normalizeDifficulty(raw: unknown): Difficulty | undefined {
  if (raw === 'easy' || raw === 'medium' || raw === 'hard') return raw;
  const s = String(raw ?? '').toLowerCase();
  if (/easy|简单|基础|容易/.test(s)) return 'easy';
  if (/hard|困难|较难|难题/.test(s)) return 'hard';
  if (/medium|中等/.test(s)) return 'medium';
  return undefined;
}

export function normalizeQuestions(raw: unknown, source: 'imported' | 'generated'): Question[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else {
    const obj = asRecord(raw);
    const candidate = obj.questions ?? obj.data ?? obj.items ?? obj.list;
    if (Array.isArray(candidate)) list = candidate;
  }

  const now = Date.now();
  const out: Question[] = [];
  list.forEach((item) => {
    const obj = asRecord(item);
    const stem = pickString(obj, ['stem', 'question', 'title', 'body', 'prompt', 'q']);
    if (!stem) return;

    let options = normalizeOptions(obj.options ?? obj.choices);
    let rawAnswer = obj.answer ?? obj.correctAnswer ?? obj.correct_answer ?? obj.answerKey ?? '';
    if (Array.isArray(rawAnswer)) rawAnswer = rawAnswer.join('');
    const answerStr = String(rawAnswer ?? '').trim();

    const type = normalizeType(obj.type ?? obj.questionType ?? obj.kind, options, answerStr);
    if (type === 'judge') options = [];
    if (type !== 'judge' && options.length === 0 && type !== 'short' && type !== 'fill') {
      // No options, cannot really be a choice question
      if (!answerStr) return;
    }

    let answer = '';
    let multiple = false;
    if (type === 'mcq') {
      if (!options.length) return;
      answer = normalizeLetters(answerStr, options);
      if (!answer) answer = answerStr;
      multiple = Boolean(obj.multiple ?? obj.isMultiple ?? obj.multi) || answer.length > 1;
    } else if (type === 'judge') {
      answer = normalizeJudge(answerStr);
      if (!answer) answer = answerStr;
    } else {
      answer = cleanText(typeof rawAnswer === 'string' ? rawAnswer : Array.isArray(rawAnswer) ? rawAnswer.join('\n') : String(rawAnswer ?? ''));
      options = [];
    }

    const optionReasons = Array.isArray(obj.optionAnalysis)
      ? obj.optionAnalysis
          .map((x) => {
            const o = asRecord(x);
            return `${String(o.label ?? '')}：${String(o.reason ?? o.explanation ?? '')}`;
          })
          .filter((x) => x.length > 2)
          .join('；')
      : '';

    const knowledgePoint = oneLine(obj.knowledgePoint ?? obj.knowledge_point ?? obj.concept ?? obj.topic) || '未分类知识点';
    const detailedSummary = pickString(obj, ['detailedSummary', 'detailed_summary', 'detail', 'knowledgeSummary', 'summaryDetailed']);
    const briefSummary = pickString(obj, ['briefSummary', 'brief_summary', 'brief', 'quickSummary']) || optionReasons;
    const explanation = pickString(obj, ['explanation', 'analysis', 'reason', 'commentary']);
    let keyPoints = normalizeKeyPoints(obj.keyPoints ?? obj.key_points ?? obj.memoryPoints);
    if (!keyPoints.length) keyPoints = [knowledgePoint];
    const needsReview = Boolean(obj.needsReview ?? obj.needs_review) || !answer || (type === 'mcq' && !/^[A-H]+$/.test(answer));

    out.push({
      id: uid('q'),
      type,
      stem,
      options,
      multiple,
      answer,
      explanation,
      knowledgePoint,
      detailedSummary,
      briefSummary,
      keyPoints,
      difficulty: normalizeDifficulty(obj.difficulty),
      source,
      needsReview,
      mastery: 'new',
      timesReviewed: 0,
      correctCount: 0,
      wrongCount: 0,
      createdAt: now
    });
  });
  return out;
}

export function normalizeNotes(raw: unknown): KnowledgeNote[] {
  const obj = asRecord(raw);
  const list = Array.isArray(raw) ? raw : Array.isArray(obj.notes) ? obj.notes : Array.isArray(obj.data) ? obj.data : [];
  const now = Date.now();
  const out: KnowledgeNote[] = [];
  list.forEach((item) => {
    const n = asRecord(item);
    const title = oneLine(n.title ?? n.knowledgePoint ?? n.name ?? n.topic);
    if (!title) return;
    const detailed = pickString(n, ['detailed', 'detailedSummary', 'detail', 'summary']);
    const brief = pickString(n, ['brief', 'briefSummary', 'quick', 'quickSummary']);
    const keyPoints = normalizeKeyPoints(n.keyPoints ?? n.key_points ?? n.points);
    if (!detailed && !brief && !keyPoints.length) return;
    out.push({ id: uid('note'), title, detailed, brief, keyPoints, createdAt: now });
  });
  return out;
}

export function stemKey(stem: string): string {
  return stem.toLowerCase().replace(/[\s\u3000]+/g, '').replace(/[，。；：、？！,.;:?!'"“”‘’（）()【】\[\]]/g, '');
}

export function dedupeQuestions(existing: Question[], incoming: Question[]): Question[] {
  const seen = new Set(existing.map((q) => stemKey(q.stem)));
  const out: Question[] = [];
  for (const q of incoming) {
    const key = stemKey(q.stem);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(q);
  }
  return out;
}

export function dedupeNotes(existing: KnowledgeNote[], incoming: KnowledgeNote[]): KnowledgeNote[] {
  const seen = new Set(existing.map((n) => n.title.toLowerCase().replace(/\s+/g, '')));
  const out: KnowledgeNote[] = [];
  for (const n of incoming) {
    const key = n.title.toLowerCase().replace(/\s+/g, '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(n);
  }
  return out;
}
