import type { ApiSettings, GenerationOptions, KnowledgeNote, Question, SourceDoc } from '../types';
import { AiError, callChat, isAbortError, parseJsonResponse } from './ai';
import { chunkQuestionBank, chunkText, countTotal, distributeCounts, splitBatch } from './chunk';
import { dedupeNotes, dedupeQuestions, normalizeNotes, normalizeQuestions } from './normalize';
import { buildGenerateMessages, buildNotesMessages, buildParseMessages, describeCounts } from './prompts';

export interface TaskProgress {
  progress: number | null;
  detail: string;
}

export type ProgressCallback = (p: TaskProgress) => void;

export interface QuestionsTaskResult {
  questions: Question[];
  warnings: string[];
}

function isFatalAiError(err: unknown): boolean {
  if (!(err instanceof AiError)) return false;
  if (err.status === 401 || err.status === 402 || err.status === 403 || err.status === 404 || err.status === 400) return true;
  return /API Key|余额|未授权|没有权限|模型名称|API 地址/.test(err.message);
}

async function requestJson(
  settings: ApiSettings,
  messages: ReturnType<typeof buildParseMessages>,
  options: { maxTokens: number; temperature: number; signal?: AbortSignal }
): Promise<unknown> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const content = await callChat(settings, messages, {
        json: true,
        maxTokens: options.maxTokens,
        temperature: options.temperature,
        signal: options.signal
      });
      return parseJsonResponse(content);
    } catch (err) {
      lastError = err;
      if (isAbortError(err) || isFatalAiError(err)) throw err;
      if (attempt === 0) await new Promise((r) => window.setTimeout(r, 700));
    }
  }
  throw lastError;
}

function combineDocs(docs: SourceDoc[]): string {
  return docs
    .map((d) => `【资料：${d.name}】\n${d.text}`)
    .join('\n\n')
    .trim();
}

export async function analyzeQuestionBank(
  settings: ApiSettings,
  docs: SourceDoc[],
  signal?: AbortSignal,
  onProgress: ProgressCallback = () => {}
): Promise<QuestionsTaskResult> {
  const text = combineDocs(docs);
  if (!text) throw new Error('还没有可解析的资料，请先导入题库或粘贴文字。');
  const chunks = chunkQuestionBank(text, 2000, 10);
  if (!chunks.length) throw new Error('资料内容为空，无法解析。');

  const collected: Question[] = [];
  const warnings: string[] = [];
  let firstError: unknown = null;

  for (let i = 0; i < chunks.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    onProgress({
      progress: i / chunks.length,
      detail: `正在解析原题与知识点（第 ${i + 1}/${chunks.length} 段）…`
    });
    try {
      const raw = await requestJson(settings, buildParseMessages(chunks[i], i + 1, chunks.length), {
        maxTokens: 8000,
        temperature: 0.2,
        signal
      });
      const fresh = normalizeQuestions(raw, 'imported');
      collected.push(...dedupeQuestions(collected, fresh));
    } catch (err) {
      if (isAbortError(err)) throw err;
      if (isFatalAiError(err)) throw err;
      if (!firstError) firstError = err;
      warnings.push(`第 ${i + 1} 段未能解析：${err instanceof Error ? err.message : '未知错误'}`);
    }
    onProgress({
      progress: (i + 1) / chunks.length,
      detail: `已完成 ${i + 1}/${chunks.length} 段，识别到 ${collected.length} 道题`
    });
  }

  if (!collected.length) {
    if (firstError) throw new Error(firstError instanceof Error ? firstError.message : 'AI 解析失败');
    throw new Error('没有识别到题目。请确认导入的是包含题目的题库；如果是讲义，请改用「按讲义出题」。');
  }
  return { questions: collected, warnings };
}

export async function generateQuestions(
  settings: ApiSettings,
  docs: SourceDoc[],
  options: GenerationOptions,
  signal?: AbortSignal,
  onProgress: ProgressCallback = () => {}
): Promise<QuestionsTaskResult> {
  const text = combineDocs(docs);
  if (!text) throw new Error('还没有可用资料，请先导入讲义或粘贴文字。');
  const totalRequested = countTotal(options);
  if (totalRequested <= 0) throw new Error('请至少设置一种题型的数量。');

  const chunks = chunkText(text, 5200);
  if (!chunks.length) throw new Error('资料内容为空，无法出题。');

  const perChunk = distributeCounts(options, chunks.length);
  const batches: Array<{ text: string; counts: { mcq: number; judge: number; fill: number; short: number }; chunkIndex: number }> = [];
  chunks.forEach((chunk, idx) => {
    for (const counts of splitBatch(perChunk[idx], 8)) {
      if (countTotal(counts) > 0) batches.push({ text: chunk, counts, chunkIndex: idx });
    }
  });

  const collected: Question[] = [];
  const warnings: string[] = [];
  let firstError: unknown = null;

  for (let b = 0; b < batches.length; b += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const batch = batches[b];
    onProgress({
      progress: b / batches.length,
      detail: `正在出题（第 ${b + 1}/${batches.length} 批：${describeCounts(batch.counts)}）…`
    });
    try {
      const raw = await requestJson(
        settings,
        buildGenerateMessages(batch.text, batch.counts, options.difficulty, batch.chunkIndex + 1, chunks.length),
        { maxTokens: 8000, temperature: 0.55, signal }
      );
      const fresh = normalizeQuestions(raw, 'generated');
      if (fresh.length) {
        fresh.forEach((q) => {
          if (!q.difficulty) q.difficulty = options.difficulty;
        });
        collected.push(...dedupeQuestions(collected, fresh));
      }
    } catch (err) {
      if (isAbortError(err)) throw err;
      if (isFatalAiError(err)) throw err;
      if (!firstError) firstError = err;
      warnings.push(`第 ${b + 1} 批未能生成：${err instanceof Error ? err.message : '未知错误'}`);
    }
    onProgress({
      progress: (b + 1) / batches.length,
      detail: `已生成 ${collected.length} 道题（完成 ${b + 1}/${batches.length} 批）`
    });
  }

  if (!collected.length) {
    if (firstError) throw new Error(firstError instanceof Error ? firstError.message : 'AI 出题失败');
    throw new Error('AI 没有返回可用题目，请重试或减少题量。');
  }
  return { questions: collected, warnings };
}

export async function generateKnowledgeNotes(
  settings: ApiSettings,
  docs: SourceDoc[],
  signal?: AbortSignal,
  onProgress: ProgressCallback = () => {}
): Promise<{ notes: KnowledgeNote[]; warnings: string[] }> {
  const text = combineDocs(docs);
  if (!text) throw new Error('还没有可用资料，请先导入讲义或粘贴文字。');
  const chunks = chunkText(text, 6500);
  if (!chunks.length) throw new Error('资料内容为空，无法总结。');

  const collected: KnowledgeNote[] = [];
  const warnings: string[] = [];
  let firstError: unknown = null;

  for (let i = 0; i < chunks.length; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    onProgress({ progress: i / chunks.length, detail: `正在总结知识点（第 ${i + 1}/${chunks.length} 段）…` });
    try {
      const raw = await requestJson(settings, buildNotesMessages(chunks[i], i + 1, chunks.length), {
        maxTokens: 4500,
        temperature: 0.3,
        signal
      });
      const fresh = normalizeNotes(raw);
      collected.push(...dedupeNotes(collected, fresh));
    } catch (err) {
      if (isAbortError(err)) throw err;
      if (isFatalAiError(err)) throw err;
      if (!firstError) firstError = err;
      warnings.push(`第 ${i + 1} 段未能总结：${err instanceof Error ? err.message : '未知错误'}`);
    }
    onProgress({ progress: (i + 1) / chunks.length, detail: `已总结 ${collected.length} 个知识点（完成 ${i + 1}/${chunks.length} 段）` });
  }

  if (!collected.length) {
    if (firstError) throw new Error(firstError instanceof Error ? firstError.message : 'AI 总结失败');
    throw new Error('AI 没有返回可用知识点，请重试。');
  }
  return { notes: collected, warnings };
}
