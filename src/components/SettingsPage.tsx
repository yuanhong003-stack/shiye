import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Download,
  Eye,
  EyeOff,
  FolderUp,
  KeyRound,
  LoaderCircle,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
  Wifi
} from 'lucide-react';
import type { ApiSettings, AuthUser, ProviderId, StudySet, SyncStatus, ToastTone } from '../types';
import { testConnection } from '../lib/ai';
import { PROVIDER_PRESETS, exportAllData, parseImportedData } from '../lib/storage';
import { downloadBlob, formatDate, sanitizeFilename } from '../lib/utils';
import { Segmented } from './ui';

interface Props {
  settings: ApiSettings;
  sets: StudySet[];
  cloudConfigured: boolean;
  user: AuthUser | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: number | null;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onSyncNow: () => void;
  onSignOut: () => Promise<void>;
  onSave: (settings: ApiSettings) => void;
  onImportSets: (sets: StudySet[]) => void;
  onClearAll: () => void;
  onToast: (message: string, tone?: ToastTone) => void;
}

export function SettingsPage({
  settings,
  sets,
  cloudConfigured,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  onOpenAuth,
  onSyncNow,
  onSignOut,
  onSave,
  onImportSets,
  onClearAll,
  onToast
}: Props) {
  const [form, setForm] = useState<ApiSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  // Adopt API settings pulled from the account, unless the user is editing the form.
  useEffect(() => {
    if (!dirty) setForm(settings);
  }, [settings, dirty]);

  const update = (patch: Partial<ApiSettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
    setTestResult(null);
  };

  const chooseProvider = (provider: ProviderId) => {
    const preset = PROVIDER_PRESETS[provider];
    if (provider === 'custom') {
      update({ provider });
    } else {
      update({ provider, baseUrl: preset.baseUrl, model: preset.model });
    }
  };

  const validate = (s: ApiSettings): string | null => {
    if (!s.apiKey.trim()) return '请填写 API Key。';
    if (!s.baseUrl.trim()) return '请填写 API 地址。';
    if (!/^https?:\/\//i.test(s.baseUrl.trim())) return 'API 地址需要以 http:// 或 https:// 开头。';
    if (!s.model.trim()) return '请填写模型名称。';
    return null;
  };

  const save = () => {
    const err = validate(form);
    if (err) {
      onToast(err, 'error');
      return;
    }
    const next: ApiSettings = {
      provider: form.provider,
      apiKey: form.apiKey.trim(),
      baseUrl: form.baseUrl.trim(),
      model: form.model.trim()
    };
    onSave(next);
    setDirty(false);
    onToast(user ? 'API 设置已保存，正在同步到你的账号。' : 'API 设置已保存在当前浏览器中。', 'success');
  };

  const test = async () => {
    const err = validate(form);
    if (err) {
      setTestResult({ ok: false, message: err });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const reply = await testConnection({
        provider: form.provider,
        apiKey: form.apiKey.trim(),
        baseUrl: form.baseUrl.trim(),
        model: form.model.trim()
      });
      setTestResult({ ok: true, message: `连接成功，模型回复：${reply.slice(0, 60)}` });
    } catch (e) {
      setTestResult({ ok: false, message: e instanceof Error ? e.message : '连接失败，请检查配置。' });
    } finally {
      setTesting(false);
    }
  };

  const backup = () => {
    const json = exportAllData(sets);
    downloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), `拾叶备份-${sanitizeFilename(formatDate(Date.now()))}.json`);
    onToast('已导出全部学习数据（不包含 API Key）。', 'success');
  };

  const importBackup = async (file: File) => {
    try {
      const setsIn = parseImportedData(await file.text());
      onImportSets(setsIn);
      onToast(`已导入 ${setsIn.length} 个资料集。`, 'success');
    } catch (e) {
      onToast(e instanceof Error ? e.message : '导入失败。', 'error');
    }
  };

  const preset = PROVIDER_PRESETS[form.provider];
  const syncTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
    : '';
  const syncBadgeTone = syncStatus === 'error' ? ' soft-badge-warm' : user && syncStatus !== 'syncing' ? ' soft-badge-green' : '';

  return (
    <div className="page settings-page">
      <header className="page-head">
        <div>
          <p className="eyebrow">设置</p>
          <h1>接口与数据</h1>
          <p className="page-sub">账号、AI 接口与本地数据</p>
        </div>
      </header>

      <section className="card account-card">
        <div className="section-head">
          <div>
            <p className="section-kicker">账号与同步</p>
            <h3>{user ? user.username : '跨设备同步'}</h3>
          </div>
          <span className={`soft-badge${syncBadgeTone}`}>
            {user ? (
              syncStatus === 'syncing' ? <LoaderCircle size={13} className="spin" /> : syncStatus === 'error' ? <CloudOff size={13} /> : <Cloud size={13} />
            ) : (
              <UserRound size={13} />
            )}
            {user
              ? syncStatus === 'syncing'
                ? '同步中'
                : syncStatus === 'error'
                  ? '同步失败'
                  : syncStatus === 'synced'
                    ? '已同步'
                    : '已登录'
              : '未登录'}
          </span>
        </div>

        {!cloudConfigured ? (
          <div className="account-note">
            <strong>云同步尚未配置</strong>
            <p>
              请在部署环境中填写 <code>VITE_SUPABASE_URL</code> 和 <code>VITE_SUPABASE_ANON_KEY</code>，并在 Supabase 项目的 SQL Editor 中执行 <code>supabase/schema.sql</code>。
              配置完成后，这里会出现登录和注册入口。
            </p>
          </div>
        ) : user ? (
          <>
            <p className="account-copy">
              已登录为 <strong>{user.username}</strong>。资料集、题目、复习进度和 API 设置会同步到这个账号。
            </p>
            <p className={`account-sync sync-${syncStatus}`} role="status">
              {syncStatus === 'syncing' ? (
                <LoaderCircle size={15} className="spin" />
              ) : syncStatus === 'error' ? (
                <CloudOff size={15} />
              ) : (
                <Cloud size={15} />
              )}
              <span>
                {syncStatus === 'syncing'
                  ? '正在同步学习记录…'
                  : syncStatus === 'error'
                    ? `同步失败：${syncError || '请检查网络后重试。'}`
                    : syncStatus === 'synced'
                      ? `已同步${syncTime ? ` · 上次同步 ${syncTime}` : ''}`
                      : '登录成功，等待同步…'}
              </span>
            </p>
            <div className="account-actions">
              <button type="button" className="btn btn-secondary" onClick={onSyncNow} disabled={syncStatus === 'syncing' || signingOut}>
                <RefreshCw size={16} className={syncStatus === 'syncing' ? 'spin' : undefined} />
                {syncStatus === 'syncing' ? '正在同步…' : '立即同步'}
              </button>
              {!confirmSignOut ? (
                <button
                  type="button"
                  className="btn btn-ghost-danger"
                  disabled={signingOut}
                  onClick={() => {
                    setConfirmSignOut(true);
                    window.setTimeout(() => setConfirmSignOut(false), 4000);
                  }}
                >
                  <LogOut size={16} />
                  退出登录
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={signingOut}
                  onClick={() => {
                    setConfirmSignOut(false);
                    setSigningOut(true);
                    void onSignOut().finally(() => setSigningOut(false));
                  }}
                >
                  {signingOut ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                  {signingOut ? '正在退出…' : '再点一次确认退出'}
                </button>
              )}
            </div>
            <p className="field-hint">
              退出登录前会自动同步并清除本机缓存，云端记录仍保留，下次登录即可恢复；网络不可用时未同步的本机修改可能丢失。API Key 会同步到你的账号数据库，请妥善保管账号密码。
            </p>
          </>
        ) : (
          <>
            <p className="account-copy">
              登录后，手机和电脑不需要连接同一个 Wi-Fi，也能共用资料集、题目、复习进度和 API 设置。
            </p>
            <div className="account-actions">
              <button type="button" className="btn btn-primary" onClick={() => onOpenAuth('login')}>
                <LogIn size={16} />
                登录
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => onOpenAuth('register')}>
                注册账号
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card settings-card">
        <div className="section-head">
          <div>
            <p className="section-kicker">AI 接口</p>
            <h3>连接你的模型服务</h3>
          </div>
          <span className="soft-badge soft-badge-green">
            <KeyRound size={13} />
            自带 API Key
          </span>
        </div>

        <div className="field-group">
          <span className="field-label">服务商</span>
          <Segmented
            ariaLabel="AI 服务商"
            value={form.provider}
            onChange={chooseProvider}
            options={[
              { value: 'deepseek', label: 'DeepSeek' },
              { value: 'openai', label: 'OpenAI' },
              { value: 'custom', label: '自定义' }
            ]}
          />
          <p className="field-hint">{preset.hint}</p>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="api-key">API Key</label>
          <div className="input-with-action">
            <input
              id="api-key"
              className="input"
              type={showKey ? 'text' : 'password'}
              placeholder={form.provider === 'deepseek' ? 'sk-…' : '粘贴你的 API Key'}
              value={form.apiKey}
              onChange={(e) => update({ apiKey: e.target.value })}
              autoComplete="off"
              spellCheck={false}
            />
            <button type="button" className="input-action" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}>
              {showKey ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="api-base">API 地址（Base URL）</label>
          <input
            id="api-base"
            className="input"
            placeholder="https://api.deepseek.com"
            value={form.baseUrl}
            onChange={(e) => update({ baseUrl: e.target.value, provider: form.provider === 'deepseek' && e.target.value !== PROVIDER_PRESETS.deepseek.baseUrl ? 'custom' : form.provider })}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="field-hint">请求会自动发送到「地址 + /chat/completions」。DeepSeek 填 https://api.deepseek.com 即可。</p>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="api-model">模型</label>
          <input
            id="api-model"
            className="input"
            placeholder={form.provider === 'custom' ? '例如 deepseek-chat' : preset.model}
            value={form.model}
            onChange={(e) => update({ model: e.target.value })}
            autoComplete="off"
            spellCheck={false}
          />
          <p className="field-hint">
            {form.provider === 'deepseek' ? '推荐 deepseek-chat；需要更强推理时可填 deepseek-reasoner（更慢、费用更高）。' : '填写服务商提供的模型 ID。'}
          </p>
        </div>

        {testResult ? (
          <div className={`test-result ${testResult.ok ? 'is-ok' : 'is-error'}`} role="status">
            {testResult.ok ? <CheckCircle2 size={17} /> : <Wifi size={17} />}
            <span>{testResult.message}</span>
          </div>
        ) : null}

        <div className="settings-actions">
          <button type="button" className="btn btn-secondary" onClick={test} disabled={testing}>
            {testing ? <LoaderCircle size={17} className="spin" /> : <Wifi size={17} />}
            {testing ? '正在连接…' : '测试连接'}
          </button>
          <button type="button" className={dirty ? 'btn btn-primary' : 'btn btn-primary'} onClick={save}>
            <Save size={17} />
            保存设置
          </button>
        </div>
        <p className="field-hint settings-save-hint">
          {dirty
            ? '有修改尚未保存。'
            : user
              ? '已登录：保存后会同步到你的账号；测试会使用当前填写的配置。'
              : '测试会使用当前填写的配置；修改后记得保存。'}
        </p>
      </section>

      <section className="card settings-card">
        <div className="section-head">
          <div>
            <p className="section-kicker">数据管理</p>
            <h3>备份与迁移</h3>
          </div>
          <span className="soft-badge">{sets.length} 个资料集</span>
        </div>
        <div className="data-actions">
          <button type="button" className="btn btn-secondary" onClick={backup}>
            <Download size={17} />
            导出全部学习数据
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => importRef.current?.click()}>
            <FolderUp size={17} />
            导入备份
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void importBackup(file);
              e.target.value = '';
            }}
          />
        </div>
        <p className="field-hint">备份文件包含所有资料集、题目和知识点，不包含 API Key。导入时同 ID 的资料集会更新，其余会保留。</p>
        <div className="danger-zone">
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-ghost-danger"
              onClick={() => {
                setConfirmClear(true);
                window.setTimeout(() => setConfirmClear(false), 5000);
              }}
            >
              <Trash2 size={16} />
              清空全部学习数据
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setConfirmClear(false);
                onClearAll();
              }}
            >
              <RotateCcw size={16} />
              再点一次确认清空（不可恢复）
            </button>
          )}
        </div>
      </section>

      <details className="card privacy-card">
        <summary className="privacy-head">
          <span className="privacy-icon">
            <ShieldCheck size={21} />
          </span>
          <div className="privacy-head-text">
            <h3>数据与隐私</h3>
            <p>本地存储、账号同步与 API Key 说明</p>
          </div>
          <ChevronDown size={18} className="privacy-chevron" aria-hidden="true" />
        </summary>
        <div className="privacy-body">
          <p>
            未登录时，资料、题目、知识点和复习记录只保存在当前浏览器的 IndexedDB 中；登录后，它们和 API 设置会同步到你的 Supabase 账号。
          </p>
          <ul className="privacy-list">
            <li><Cloud size={15} /> 未登录不会上传学习数据；登录后仅在你自己的账号范围内读写云端数据（Row Level Security）。</li>
            <li><CheckCircle2 size={15} /> 只有点击 AI 功能时，当前资料才会发送到你配置的模型服务商；API Key 保存在本机并同步到你的账号数据库。</li>
            <li><CloudOff size={15} /> 清除浏览器网站数据会丢失本机缓存，云端账号记录不受影响；仍建议定期导出备份。</li>
          </ul>
        </div>
      </details>

      <section className="card about-card">
        <div className="about-mark">拾</div>
        <div>
          <h3>拾叶 · 期末复习</h3>
          <p>版本 0.4.0 · 本地优先、可选云同步的 PWA 学习工具</p>
          <p className="about-meta">支持 PDF、PPTX、DOCX、XLSX/CSV、TXT/MD、图片 OCR，选择题、判断题卡片复习，填空与简答知识点整理，以及 Word / PDF 导出。</p>
        </div>
      </section>
    </div>
  );
}
