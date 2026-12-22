import type { ApiSettings } from '../types';
import type { ChatMessage } from './prompts';

export class AiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = 'AiError';
    this.status = status;
  }
}

export function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err instanceof Error && (err.name === 'AbortError' || /aborted|abort/i.test(err.message)))
  );
}

export function getChatEndpoint(baseUrl: string): string {
  const trimmed = (baseUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) throw new AiError('还没有填写 API 地址，请先到「设置」中配置。');
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

function describeHttpError(status: number, serverMessage: string): string {
  const extra = serverMessage ? `（${serverMessage}）` : '';
  if (status === 401) return `API Key 无效或未授权，请检查设置。${extra}`;
  if (status === 402) return `API 账户余额不足，请充值后重试。${extra}`;
  if (status === 403) return `没有权限访问该模型或接口。${extra}`;
  if (status === 404) return `接口地址或模型不存在，请检查 API 地址与模型名。${extra}`;
  if (status === 429) return `请求太频繁或额度不足，请稍后再试。${extra}`;
  if (status >= 500) return `AI 服务暂时不可用（${status}），请稍后重试。${extra}`;
  return `AI 请求失败（${status}）${extra}`;
}

interface ChatOptions {
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export async function callChat(settings: ApiSettings, messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
  const apiKey = (settings.apiKey || '').trim();
  const model = (settings.model || '').trim();
  if (!apiKey) throw new AiError('还没有填写 API Key，请先到「设置」中配置。');
  if (!model) throw new AiError('还没有填写模型名称，请先到「设置」中配置。');
  const endpoint = getChatEndpoint(settings.baseUrl);

  const tryOnce = async (jsonMode: boolean): Promise<{ text: string; status: number; ok: boolean; raw: string }> => {
    const timeoutMs = options.timeoutMs ?? 180000;
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const onOuterAbort = () => controller.abort();
    if (options.signal) {
      if (options.signal.aborted) controller.abort();
      else options.signal.addEventListener('abort', onOuterAbort, { once: true });
    }

    try {
      const body: Record<string, unknown> = {
        model,
        messages,
        max_tokens: options.maxTokens ?? 4096,
        temperature: options.temperature ?? 0.3,
        stream: false
      };
      if (jsonMode) body.response_format = { type: 'json_object' };

      let res: Response;
      try {
        res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`
          },
          body: JSON.stringify(body),
          signal: controller.signal
        });
      } catch (err) {
        if (timedOut) throw new AiError('请求超时，请检查网络，或稍后重试。');
        if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        if (err instanceof AiError) throw err;
        throw new AiError(
          '无法连接到 AI 接口。请检查网络与 API 地址；如果使用自定义服务，请确认它允许浏览器跨域（CORS）调用。'
        );
      }

      const raw = await res.text().catch(() => '');
      if (!res.ok) {
        let serverMessage = '';
        try {
          const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
          if (parsed && typeof parsed === 'object') {
            const e = parsed.error;
            serverMessage = typeof e === 'string' ? e : e?.message || parsed.message || '';
          }
        } catch {
          serverMessage = raw.slice(0, 180);
        }
        return { text: '', status: res.status, ok: false, raw: serverMessage };
      }

      let data: unknown;
      try {
        data = JSON.parse(raw);
      } catch {
        throw new AiError('AI 返回了无法解析的数据，请检查 API 地址是否为 OpenAI 兼容接口。');
      }
      const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content;
      let text = '';
      if (typeof content === 'string') text = content;
      else if (Array.isArray(content)) {
        text = content
          .map((part) => (typeof part === 'string' ? part : typeof (part as { text?: unknown })?.text === 'string' ? String((part as { text?: string }).text) : ''))
          .join('');
      }
      return { text: text.trim(), status: res.status, ok: true, raw };
    } finally {
      window.clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onOuterAbort);
    }
  };

  if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const first = await tryOnce(Boolean(options.json));
  if (first.ok) {
    if (!first.text) throw new AiError('AI 返回了空内容，请稍后重试或更换模型。');
    return first.text;
  }

  // Some OpenAI-compatible providers do not support response_format; retry plainly.
  if (options.json && first.status === 400 && /response_format|json_object|unsupported|not support/i.test(first.raw)) {
    const second = await tryOnce(false);
    if (second.ok && second.text) return second.text;
    if (!second.ok) throw new AiError(describeHttpError(second.status, second.raw), second.status);
  }
  throw new AiError(describeHttpError(first.status, first.raw), first.status);
}

/** Strip fences/prose around a JSON object and parse it. */
export function parseJsonResponse(text: string): unknown {
  let s = text.trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();

  const tryParse = (candidate: string): unknown | undefined => {
    try {
      return JSON.parse(candidate);
    } catch {
      try {
        return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1'));
      } catch {
        return undefined;
      }
    }
  };

  const direct = tryParse(s);
  if (direct !== undefined) return direct;

  // Extract from the first JSON object/array to its balanced closing bracket.
  const firstObj = s.indexOf('{');
  const firstArr = s.indexOf('[');
  let start = -1;
  if (firstObj >= 0 && (firstArr < 0 || firstObj < firstArr)) start = firstObj;
  else if (firstArr >= 0) start = firstArr;
  if (start < 0) throw new AiError('AI 返回的内容不是有效的 JSON，请重试。');

  const open = s[start];
  const close = open === '{' ? '}' : ']';
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < s.length; i += 1) {
    const ch = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end > start) {
    const parsed = tryParse(s.slice(start, end + 1));
    if (parsed !== undefined) return parsed;
  }
  throw new AiError('AI 返回的 JSON 不完整，可能是输出被截断。请重试，或减少一次生成的题量。');
}

export async function testConnection(settings: ApiSettings): Promise<string> {
  const reply = await callChat(
    settings,
    [{ role: 'user', content: '请只回复：连接成功' }],
    { json: false, maxTokens: 16, temperature: 0, timeoutMs: 45000 }
  );
  return reply;
}
