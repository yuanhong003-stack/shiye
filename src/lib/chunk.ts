import { cleanText } from './utils';

/**
 * Split text into paragraph-aware chunks no longer than maxChars.
 * Long single lines are hard-split so no content gets dropped.
 */
export function chunkText(input: string, maxChars = 4200): string[] {
  const text = cleanText(input);
  if (!text) return [];
  if (text.length <= maxChars) return [text];

  const units: string[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxChars) {
      units.push(trimmed);
      continue;
    }
    for (const rawLine of trimmed.split('\n')) {
      const line = rawLine.trimEnd();
      if (!line) continue;
      if (line.length <= maxChars) {
        units.push(line);
        continue;
      }
      let cursor = 0;
      while (cursor < line.length) {
        let end = Math.min(line.length, cursor + maxChars);
        if (end < line.length) {
          // try to break at a sentence boundary near the end
          const window = line.slice(cursor, end);
          const cut = Math.max(
            window.lastIndexOf('。'),
            window.lastIndexOf('；'),
            window.lastIndexOf('！'),
            window.lastIndexOf('？'),
            window.lastIndexOf('. '),
            window.lastIndexOf('; ')
          );
          if (cut > maxChars * 0.55) end = cursor + cut + 1;
        }
        units.push(line.slice(cursor, end));
        cursor = end;
      }
    }
  }

  const chunks: string[] = [];
  let current = '';
  const flush = () => {
    if (current.trim()) chunks.push(current.trim());
    current = '';
  };
  for (const unit of units) {
    if (!current) {
      current = unit;
    } else if (current.length + 1 + unit.length <= maxChars) {
      current += `\n${unit}`;
    } else {
      flush();
      current = unit;
    }
  }
  flush();
  return chunks;
}

const QUESTION_LINE_START = /^\d{1,2}[ \t\u3000]+(?=\S)/;
const SECTION_LINE_START =
  /^(?:作业[一二三四五六七八九十]+|期末练习|单选题|多选题|判断题|填空题|简答题|程序设计题|第[一二三四五六七八九十]+[章节部分]|【)/;

/**
 * Split question-bank text into chunks along question boundaries.
 * Keeps whole questions (stem + options + answer + explanation) together and bounds
 * both character count and question count per chunk, so large banks don't produce
 * truncated AI JSON or questions cut in half at chunk boundaries.
 */
export function chunkQuestionBank(input: string, maxChars = 2000, maxQuestions = 10): string[] {
  const text = cleanText(input);
  if (!text) return [];
  const totalQuestions = text.split('\n').filter((line) => QUESTION_LINE_START.test(line.trim())).length;
  if (text.length <= maxChars && totalQuestions <= maxQuestions) return [text];

  const units: string[] = [];
  let current: string[] = [];
  let questionsInCurrent = 0;
  const pushCurrent = () => {
    const block = current.join('\n').trim();
    if (block) units.push(block);
    current = [];
    questionsInCurrent = 0;
  };

  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (current.length) current.push('');
      continue;
    }
    if (QUESTION_LINE_START.test(trimmed)) {
      if (questionsInCurrent > 0) pushCurrent();
      current.push(line);
      questionsInCurrent = 1;
      continue;
    }
    if (SECTION_LINE_START.test(trimmed) && questionsInCurrent > 0) {
      pushCurrent();
    }
    current.push(line);
  }
  pushCurrent();

  if (units.length <= 1) return chunkText(text, maxChars);

  const chunks: string[] = [];
  let chunk = '';
  let chunkQuestions = 0;
  const flush = () => {
    const out = chunk.trim();
    if (out) chunks.push(out);
    chunk = '';
    chunkQuestions = 0;
  };
  for (const unit of units) {
    const unitQuestionLines = unit.split('\n').filter((line) => QUESTION_LINE_START.test(line.trim())).length;
    if (unit.length > maxChars) {
      flush();
      for (const piece of chunkText(unit, maxChars)) chunks.push(piece);
      continue;
    }
    if (chunk && (chunk.length + 1 + unit.length > maxChars || chunkQuestions + unitQuestionLines > maxQuestions)) {
      flush();
    }
    chunk = chunk ? `${chunk}\n${unit}` : unit;
    chunkQuestions += unitQuestionLines;
  }
  flush();
  return chunks;
}

export function distributeCounts(
  counts: { mcq: number; judge: number; fill: number; short: number },
  parts: number
): Array<{ mcq: number; judge: number; fill: number; short: number }> {
  const keys: Array<keyof typeof counts> = ['mcq', 'judge', 'fill', 'short'];
  const result = Array.from({ length: parts }, () => ({ mcq: 0, judge: 0, fill: 0, short: 0 }));
  for (const key of keys) {
    const total = Math.max(0, Math.floor(counts[key] || 0));
    const base = Math.floor(total / parts);
    const remainder = total % parts;
    for (let i = 0; i < parts; i += 1) {
      result[i][key] = base + (i < remainder ? 1 : 0);
    }
  }
  return result;
}

export function countTotal(counts: { mcq: number; judge: number; fill: number; short: number }): number {
  return (counts.mcq || 0) + (counts.judge || 0) + (counts.fill || 0) + (counts.short || 0);
}

/** Break a batch of requested counts into sub-batches of at most maxPerBatch questions. */
export function splitBatch(
  counts: { mcq: number; judge: number; fill: number; short: number },
  maxPerBatch = 8
): Array<{ mcq: number; judge: number; fill: number; short: number }> {
  const keys: Array<keyof typeof counts> = ['mcq', 'judge', 'fill', 'short'];
  const remaining = { ...counts };
  const batches: Array<{ mcq: number; judge: number; fill: number; short: number }> = [];
  while (countTotal(remaining) > 0) {
    const batch = { mcq: 0, judge: 0, fill: 0, short: 0 };
    let space = maxPerBatch;
    for (const key of keys) {
      const take = Math.min(space, remaining[key]);
      batch[key] = take;
      remaining[key] -= take;
      space -= take;
      if (space <= 0) break;
    }
    batches.push(batch);
  }
  return batches;
}
