import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { ApiSettings, AuthUser, CloudStudyData, ProviderId } from '../types';
import { PROVIDER_PRESETS } from './storage';
import { canonicalizeCloudData, normalizeCloudData } from './sync';

// Accept both the plain project URL and one ending in /rest/v1/ (as shown by Supabase's Data API page).
const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL ?? '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/rest\/v1$/i, '')
  .replace(/\/+$/, '');
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isCloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const CLOUD_NOT_CONFIGURED_MESSAGE =
  '云同步尚未配置。请在环境变量中填写 VITE_SUPABASE_URL 和 VITE_SUPABASE_ANON_KEY，并执行 supabase/schema.sql。';

export const supabase: SupabaseClient | null = isCloudConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'shiye.auth.v1'
      }
    })
  : null;

function client(): SupabaseClient {
  if (!supabase) throw new Error(CLOUD_NOT_CONFIGURED_MESSAGE);
  return supabase;
}

/* ---------- Username + password auth ---------- */

const USERNAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]+$/;

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): string | null {
  const value = raw.trim();
  if (!value) return '请输入用户名。';
  if (value.length < 2 || value.length > 20) return '用户名长度需为 2–20 个字符。';
  if (!USERNAME_RE.test(value)) return '用户名只能包含中文、字母、数字和下划线。';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return '请输入密码。';
  if (password.length < 6) return '密码至少需要 6 位。';
  return null;
}

function hash64(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Supabase Auth needs an email-shaped identifier. We never send mail; a deterministic
 * internal address is derived from the normalized username, so users only see a username.
 */
export function usernameToEmail(username: string): string {
  return `u_${hash64(normalizeUsername(username))}@user.shiye.app`;
}

function mapAuthError(message: string, mode: 'login' | 'register'): string {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login credentials')) return '用户名或密码不正确。';
  if (m.includes('user already registered') || m.includes('already been registered') || m.includes('already exists')) {
    return '这个用户名已被使用，换一个试试。';
  }
  if (m.includes('password should be at least') || m.includes('password is too short')) return '密码至少需要 6 位。';
  if (m.includes('email not confirmed')) return '账号还未激活：请在 Supabase 控制台关闭 Confirm email 后重新登录。';
  if (m.includes('rate limit') || m.includes('too many')) return '操作太频繁，请稍后再试。';
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed')) {
    return '无法连接云服务，请检查网络或云服务配置。';
  }
  if (m.includes('invalid api key') || m.includes('no api key')) return '云服务配置无效，请检查 VITE_SUPABASE_ANON_KEY。';
  if (m.includes('database error saving new user')) {
    return '注册失败：用户名可能已被占用，或云数据库尚未初始化（请先执行 supabase/schema.sql）。';
  }
  return message || (mode === 'login' ? '登录失败，请重试。' : '注册失败，请重试。');
}

export function describeCloudError(err: unknown, fallback = '云同步失败，请检查网络后重试。'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const m = raw.toLowerCase();
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || m.includes('load failed')) {
    return '无法连接云服务，请检查网络后重试。';
  }
  if (m.includes('row-level security') || m.includes('permission denied')) {
    return '云数据库权限不足，请确认已执行 supabase/schema.sql。';
  }
  if (m.includes('does not exist') && (m.includes('relation') || m.includes('table'))) {
    return '云数据库尚未初始化，请先执行 supabase/schema.sql。';
  }
  if (m.includes('jwt') && (m.includes('expired') || m.includes('invalid'))) {
    return '登录已过期，请重新登录。';
  }
  if (m.includes('invalid api key') || m.includes('no api key')) {
    return '云服务配置无效，请检查 VITE_SUPABASE_ANON_KEY。';
  }
  return raw || fallback;
}

function userFromAuthUser(user: User, fallbackName?: string): AuthUser {
  const metaName = typeof user.user_metadata?.username === 'string' ? user.user_metadata.username.trim() : '';
  return { id: user.id, username: metaName || fallbackName || '用户' };
}

async function fetchProfileName(userId: string): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();
  if (error || !data) return null;
  const username = (data as { username?: unknown }).username;
  return typeof username === 'string' && username.trim() ? username : null;
}

export async function signUpWithUsername(username: string, password: string): Promise<AuthUser> {
  const uname = username.trim();
  const nameError = validateUsername(uname);
  if (nameError) throw new Error(nameError);
  const passwordError = validatePassword(password);
  if (passwordError) throw new Error(passwordError);

  const { data, error } = await client().auth.signUp({
    email: usernameToEmail(uname),
    password,
    options: { data: { username: uname } }
  });
  if (error) throw new Error(mapAuthError(error.message, 'register'));
  // With email confirmation enabled, Supabase hides existing users as a user with no identities.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error('这个用户名已被使用，换一个试试。');
  }
  if (!data.session || !data.user) {
    throw new Error('注册成功，但云服务仍要求邮箱确认。请在 Supabase 控制台关闭 Confirm email 后重新登录。');
  }
  return userFromAuthUser(data.user, uname);
}

export async function signInWithUsername(username: string, password: string): Promise<AuthUser> {
  const uname = username.trim();
  const nameError = validateUsername(uname);
  if (nameError) throw new Error(nameError);
  if (!password) throw new Error('请输入密码。');

  const { data, error } = await client().auth.signInWithPassword({
    email: usernameToEmail(uname),
    password
  });
  if (error) throw new Error(mapAuthError(error.message, 'login'));
  if (!data.session || !data.user) throw new Error('登录失败，请重试。');

  const user = userFromAuthUser(data.user, uname);
  if (!data.user.user_metadata?.username) {
    const profileName = await fetchProfileName(user.id).catch(() => null);
    if (profileName) user.username = profileName;
  }
  return user;
}

export async function getSessionUser(): Promise<AuthUser | null> {
  if (!supabase) return null;
  let user: User | undefined;
  try {
    const { data } = await supabase.auth.getSession();
    user = data.session?.user;
  } catch {
    return null;
  }
  if (!user) return null;
  const out = userFromAuthUser(user);
  if (!user.user_metadata?.username) {
    const profileName = await fetchProfileName(user.id).catch(() => null);
    if (profileName) out.username = profileName;
  }
  return out;
}

export async function signOutCloud(): Promise<void> {
  if (!supabase) return;
  try {
    const { error } = await supabase.auth.signOut();
    if (!error) return;
  } catch {
    // Offline or server unreachable: fall through and clear the local session.
  }
  const { error: localError } = await supabase.auth.signOut({ scope: 'local' });
  if (localError) throw localError;
}

/* ---------- Cloud study state ---------- */

export interface CloudStateRow {
  data: CloudStudyData;
  revision: number;
  updatedAt: number;
}

function parseStateRow(raw: unknown): CloudStateRow {
  const row = raw as { data?: unknown; revision?: unknown; updated_at?: unknown };
  return {
    data: normalizeCloudData(row.data),
    revision: Number(row.revision) || 0,
    updatedAt: typeof row.updated_at === 'string' ? Date.parse(row.updated_at) || 0 : 0
  };
}

export async function fetchCloudState(userId: string): Promise<CloudStateRow | null> {
  const { data, error } = await client()
    .from('user_state')
    .select('data, revision, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ? parseStateRow(data) : null;
}

/**
 * Optimistic concurrency: the update only succeeds when `revision` still equals
 * expectedRevision. Returns null on a conflict so the caller can pull and retry.
 */
export async function pushCloudState(
  userId: string,
  data: CloudStudyData,
  expectedRevision: number | null
): Promise<CloudStateRow | null> {
  const sb = client();
  const nowIso = new Date().toISOString();
  const payload = { data: canonicalizeCloudData(data), updated_at: nowIso };

  if (expectedRevision === null) {
    const { data: inserted, error } = await sb
      .from('user_state')
      .insert({ user_id: userId, ...payload, revision: 1 })
      .select('data, revision, updated_at')
      .maybeSingle();
    if (error) {
      if (error.code === '23505') return null; // another device created the row first
      throw error;
    }
    return inserted ? parseStateRow(inserted) : null;
  }

  const nextRevision = expectedRevision + 1;
  const { data: updated, error } = await sb
    .from('user_state')
    .update({ ...payload, revision: nextRevision })
    .eq('user_id', userId)
    .eq('revision', expectedRevision)
    .select('data, revision, updated_at')
    .maybeSingle();
  if (error) throw error;
  return updated ? parseStateRow(updated) : null;
}

/* ---------- Cloud API settings (including API Key, per user's choice) ---------- */

export interface CloudSettingsRow {
  settings: ApiSettings;
  updatedAt: number;
}

export async function fetchCloudSettings(userId: string): Promise<CloudSettingsRow | null> {
  const { data, error } = await client()
    .from('user_settings')
    .select('provider, base_url, model, api_key, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as Record<string, unknown>;
  const provider: ProviderId = row.provider === 'openai' || row.provider === 'custom' || row.provider === 'deepseek' ? row.provider : 'deepseek';
  const preset = PROVIDER_PRESETS[provider];
  const updatedAt = typeof row.updated_at === 'string' ? Date.parse(row.updated_at) || 0 : 0;
  return {
    updatedAt,
    settings: {
      provider,
      baseUrl: typeof row.base_url === 'string' ? row.base_url : preset.baseUrl,
      model: typeof row.model === 'string' ? row.model : preset.model,
      apiKey: typeof row.api_key === 'string' ? row.api_key : '',
      updatedAt
    }
  };
}

export async function pushCloudSettings(userId: string, settings: ApiSettings): Promise<number> {
  const stamp = settings.updatedAt ?? Date.now();
  const { data, error } = await client()
    .from('user_settings')
    .upsert(
      {
        user_id: userId,
        provider: settings.provider,
        base_url: settings.baseUrl,
        model: settings.model,
        api_key: settings.apiKey,
        updated_at: new Date(stamp).toISOString()
      },
      { onConflict: 'user_id' }
    )
    .select('updated_at')
    .maybeSingle();
  if (error) throw error;
  const raw = data && typeof (data as { updated_at?: unknown }).updated_at === 'string' ? (data as { updated_at: string }).updated_at : '';
  const parsed = raw ? Date.parse(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : stamp;
}
