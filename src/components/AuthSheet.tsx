import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react';
import type { AuthUser } from '../types';
import {
  CLOUD_NOT_CONFIGURED_MESSAGE,
  isCloudConfigured,
  signInWithUsername,
  signUpWithUsername,
  validatePassword,
  validateUsername
} from '../lib/cloud';
import { Segmented, Sheet } from './ui';

interface Props {
  initialMode?: 'login' | 'register';
  onClose: () => void;
  onAuthed: (user: AuthUser, mode: 'login' | 'register') => void;
}

export function AuthSheet({ initialMode = 'login', onClose, onAuthed }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const usernameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setError('');
  }, [mode]);

  useEffect(() => {
    const timer = window.setTimeout(() => usernameRef.current?.focus(), 260);
    return () => window.clearTimeout(timer);
  }, []);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    setError('');
    if (!isCloudConfigured) {
      setError(CLOUD_NOT_CONFIGURED_MESSAGE);
      return;
    }
    const nameError = validateUsername(username);
    if (nameError) {
      setError(nameError);
      return;
    }
    if (mode === 'register') {
      const passwordError = validatePassword(password);
      if (passwordError) {
        setError(passwordError);
        return;
      }
    } else if (!password) {
      setError('请输入密码。');
      return;
    }

    setBusy(true);
    try {
      const user = mode === 'login' ? await signInWithUsername(username, password) : await signUpWithUsername(username, password);
      onAuthed(user, mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试。');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={mode === 'login' ? '登录拾叶' : '注册账号'}
      subtitle="同一个账号，手机和电脑共用学习记录"
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form className="auth-form" onSubmit={(e) => void submit(e)} noValidate>
        <Segmented
          ariaLabel="登录或注册"
          value={mode}
          onChange={(value) => setMode(value)}
          options={[
            { value: 'login', label: '登录' },
            { value: 'register', label: '注册' }
          ]}
        />

        <div className="field-group">
          <label className="field-label" htmlFor="auth-username">用户名</label>
          <div className="auth-field-wrap">
            <UserRound size={17} className="auth-field-icon" aria-hidden="true" />
            <input
              id="auth-username"
              ref={usernameRef}
              className="input auth-username-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="2–20 位中文、字母、数字或下划线"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={20}
              disabled={busy}
            />
          </div>
        </div>

        <div className="field-group">
          <label className="field-label" htmlFor="auth-password">密码</label>
          <div className="input-with-action">
            <input
              id="auth-password"
              className="input auth-password-input"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? '至少 6 位' : '输入密码'}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={busy}
            />
            <button
              type="button"
              className="input-action"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {mode === 'register' ? (
            <p className="field-hint">用户名不区分大小写。忘记密码暂无法通过邮件找回，请妥善保存。</p>
          ) : null}
        </div>

        {error ? (
          <div className="form-error auth-error" role="alert">
            {error}
          </div>
        ) : null}

        <button type="submit" className="btn btn-primary btn-block auth-submit" disabled={busy}>
          {busy ? <LoaderCircle size={17} className="spin" /> : <LockKeyhole size={17} />}
          {busy ? (mode === 'login' ? '正在登录…' : '正在注册…') : mode === 'login' ? '登录' : '注册并登录'}
        </button>

        {!isCloudConfigured ? <p className="field-hint auth-config-hint">{CLOUD_NOT_CONFIGURED_MESSAGE}</p> : null}

        <div className="auth-foot">
          <p>
            {mode === 'login' ? '还没有账号？' : '已经有账号？'}
            <button type="button" className="text-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')} disabled={busy}>
              {mode === 'login' ? '注册一个' : '去登录'}
            </button>
          </p>
          <button type="button" className="text-btn text-btn-muted" onClick={onClose} disabled={busy}>
            暂不登录，先在本机使用
          </button>
        </div>
      </form>
    </Sheet>
  );
}
