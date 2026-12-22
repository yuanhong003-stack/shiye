import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

const TOTAL_SECONDS = 25 * 60;

function formatTime(total: number): string {
  const safe = Math.max(0, Math.floor(total));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export interface FocusTimerController {
  secondsLeft: number;
  running: boolean;
  open: boolean;
  total: number;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  reset: () => void;
}

/** A 25-minute focus timer that keeps running while the user moves between desk layers. */
export function useFocusTimer(): FocusTimerController {
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);
  const [running, setRunning] = useState(false);
  const [open, setOpen] = useState(false);
  const endAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (endAtRef.current === null) return;
      const left = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0) {
        setRunning(false);
        endAtRef.current = null;
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [running]);

  const toggle = useCallback(() => {
    if (running) {
      if (endAtRef.current !== null) {
        setSecondsLeft(Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000)));
      }
      endAtRef.current = null;
      setRunning(false);
      return;
    }
    const startFrom = secondsLeft <= 0 ? TOTAL_SECONDS : secondsLeft;
    setSecondsLeft(startFrom);
    endAtRef.current = Date.now() + startFrom * 1000;
    setRunning(true);
  }, [running, secondsLeft]);

  const reset = useCallback(() => {
    setRunning(false);
    endAtRef.current = null;
    setSecondsLeft(TOTAL_SECONDS);
  }, []);

  return { secondsLeft, running, open, total: TOTAL_SECONDS, setOpen, toggle, reset };
}

interface DialProps {
  timer: FocusTimerController;
}

/** The blue dial that lives on today's desk. */
export function FocusDial({ timer }: DialProps) {
  const started = timer.secondsLeft < timer.total;
  return (
    <div className={cn('focus-dial-wrap', timer.running && 'is-running')}>
      <button
        type="button"
        className="focus-dial"
        onClick={() => timer.setOpen(true)}
        aria-label={`打开专注计时器，当前 ${formatTime(timer.secondsLeft)}`}
      >
        <span className="focus-dial-time mono">{formatTime(timer.secondsLeft)}</span>
        <span className="focus-dial-play" aria-hidden="true" />
      </button>
      <span className="focus-dial-label">
        <b className="mono">FOCUS DIAL · 专注刻度盘</b>
        {timer.running ? '专注中 · 点击打开' : timer.secondsLeft <= 0 ? '这一轮结束了 · 点击重新开始' : started ? '已暂停 · 点击继续' : '点击开始 25 分钟专注'}
      </span>
    </div>
  );
}

interface OverlayProps {
  timer: FocusTimerController;
  subjectTitle: string;
}

export function FocusOverlay({ timer, subjectTitle }: OverlayProps) {
  const { open, setOpen, running, secondsLeft, total, toggle, reset } = timer;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, setOpen]);

  if (!open) return null;

  const done = secondsLeft <= 0;
  const progress = Math.max(0, Math.min(1, 1 - secondsLeft / total));
  const circumference = 2 * Math.PI * 176;

  return (
    <div className="focus-overlay" role="dialog" aria-modal="true" aria-label="专注计时">
      <div className="focus-lamp" aria-hidden="true" />
      <div className="focus-grain grain-overlay" aria-hidden="true" />
      <button type="button" className="focus-close" onClick={() => setOpen(false)} aria-label="收起专注计时">
        ×
      </button>

      <div className="focus-stage">
        <p className="focus-kicker mono">FOCUS / {subjectTitle || '拾叶'}</p>
        <div className="focus-clock">
          <svg viewBox="0 0 400 400" className="focus-clock-svg" aria-hidden="true">
            <circle cx="200" cy="200" r="176" className="focus-clock-track" />
            <circle
              cx="200"
              cy="200"
              r="176"
              className="focus-clock-progress"
              strokeDasharray={circumference}
              strokeDashoffset={circumference * (1 - progress)}
            />
            <circle cx="200" cy="200" r="154" className="focus-clock-inner" />
          </svg>
          <div className="focus-clock-center">
            <span className="focus-time mono">{formatTime(secondsLeft)}</span>
            <span className="focus-time-caption">
              {done ? '这一轮专注结束了' : running ? '正在专注 · 桌面已为你调暗' : secondsLeft < total ? '已暂停' : '25 分钟专注'}
            </span>
          </div>
        </div>
        <div className="focus-controls">
          <button type="button" className="focus-btn focus-btn-primary" onClick={toggle}>
            {running ? '暂停' : done ? '再来一轮' : '开始专注'}
          </button>
          <button type="button" className="focus-btn" onClick={reset} disabled={secondsLeft === total && !running}>
            重置 25:00
          </button>
        </div>
        <p className="focus-footnote mono">仅留下时间与这一页 · ESC 收起计时面板，计时不会停止</p>
      </div>
    </div>
  );
}
