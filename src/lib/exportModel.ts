import type { ExportOptions, ExportRange, KnowledgeNote, Question, QuestionType, StudySet } from '../types';
import { TYPE_LABEL, TYPE_ORDER, isWrong } from './decks';
import { formatDate } from './utils';

export interface ExportItem {
  number: number;
  question: Question;
}

export interface ExportSection {
  type: QuestionType;
  title: string;
  items: ExportItem[];
}

export interface ExportNoteItem {
  title: string;
  detailed: string;
  brief: string;
  keyPoints: string[];
}

export interface ExportModel {
  title: string;
  subtitle: string;
  generatedAt: number;
  range: ExportRange;
  include: ExportOptions['include'];
  sections: ExportSection[];
  notes: ExportNoteItem[];
  total: number;
  fileTag: string;
}

export const RANGE_LABEL: Record<ExportRange, string> = {
  all: '全部题目',
  choice: '选择题 + 判断题',
  fillshort: '填空题 + 简答题',
  mcq: '仅选择题',
  judge: '仅判断题',
  fill: '仅填空题',
  short: '仅简答题',
  wrong: '错题（未掌握）',
  unmastered: '未掌握题目',
  notes: '知识点手册'
};

export const RANGE_FILE_TAG: Record<ExportRange, string> = {
  all: '全部题目',
  choice: '选择判断',
  fillshort: '填空简答',
  mcq: '选择题',
  judge: '判断题',
  fill: '填空题',
  short: '简答题',
  wrong: '错题',
  unmastered: '未掌握',
  notes: '知识点手册'
};

function selectByRange(questions: Question[], range: ExportRange): Question[] {
  switch (range) {
    case 'all':
      return questions;
    case 'choice':
      return questions.filter((q) => q.type === 'mcq' || q.type === 'judge');
    case 'fillshort':
      return questions.filter((q) => q.type === 'fill' || q.type === 'short');
    case 'mcq':
      return questions.filter((q) => q.type === 'mcq');
    case 'judge':
      return questions.filter((q) => q.type === 'judge');
    case 'fill':
      return questions.filter((q) => q.type === 'fill');
    case 'short':
      return questions.filter((q) => q.type === 'short');
    case 'wrong':
      return questions.filter(isWrong);
    case 'unmastered':
      return questions.filter((q) => q.mastery !== 'mastered');
    case 'notes':
      return [];
    default:
      return questions;
  }
}

function longest(values: string[]): string {
  return values.reduce((best, cur) => (cur.trim().length > best.trim().length ? cur : best), '');
}

function aggregateNotesFromQuestions(questions: Question[]): ExportNoteItem[] {
  const groups = new Map<string, Question[]>();
  for (const q of questions) {
    const key = (q.knowledgePoint || '未分类知识点').trim();
    const list = groups.get(key) ?? [];
    list.push(q);
    groups.set(key, list);
  }
  const out: ExportNoteItem[] = [];
  for (const [title, list] of groups) {
    const keyPoints: string[] = [];
    for (const q of list) {
      for (const kp of q.keyPoints) {
        const t = kp.trim();
        if (t && !keyPoints.includes(t)) keyPoints.push(t);
      }
    }
    out.push({
      title,
      detailed: longest(list.map((q) => q.detailedSummary)),
      brief: longest(list.map((q) => q.briefSummary)),
      keyPoints: keyPoints.slice(0, 10)
    });
  }
  return out;
}

function notesFromManual(notes: KnowledgeNote[]): ExportNoteItem[] {
  return notes.map((n) => ({
    title: n.title,
    detailed: n.detailed,
    brief: n.brief,
    keyPoints: n.keyPoints
  }));
}

export function buildExportModel(set: StudySet, options: ExportOptions): ExportModel {
  const now = Date.now();
  const range = options.range;
  const base = {
    title: set.title.trim() || '复习资料',
    generatedAt: now,
    range,
    include: { ...options.include },
    fileTag: RANGE_FILE_TAG[range]
  };

  if (range === 'notes') {
    const notes = set.notes.length ? notesFromManual(set.notes) : aggregateNotesFromQuestions(set.questions);
    return {
      ...base,
      subtitle: `知识点手册 · ${formatDate(now)} · 共 ${notes.length} 个知识点`,
      sections: [],
      notes,
      total: notes.length
    };
  }

  const selected = selectByRange(set.questions, range);
  const sections: ExportSection[] = [];
  let total = 0;
  for (const type of TYPE_ORDER) {
    const list = selected.filter((q) => q.type === type);
    if (!list.length) continue;
    sections.push({
      type,
      title: TYPE_LABEL[type],
      items: list.map((question, idx) => ({ number: idx + 1, question }))
    });
    total += list.length;
  }

  return {
    ...base,
    subtitle: `${RANGE_LABEL[range]} · ${formatDate(now)} · 共 ${total} 题`,
    sections,
    notes: [],
    total
  };
}

export function optionText(item: ExportItem): string {
  const q = item.question;
  if (q.type === 'mcq') {
    return q.options.map((o) => `${o.label}. ${o.text}`).join('\n');
  }
  return '';
}

export function answerText(q: Question): string {
  if (!q.answer) return '（参考答案缺失，请核对）';
  return q.answer;
}
