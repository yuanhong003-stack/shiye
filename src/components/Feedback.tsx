import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, LoaderCircle, X } from 'lucide-react';
import type { TaskState, ToastTone } from '../types';
import { cn } from '../lib/utils';

export interface ToastData {
  id: number;
  message: string;
  tone: ToastTone;
}

export function Toast({ toast, onDismiss }: { toast: ToastData | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, toast.tone === 'error' ? 6500 : 3600);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div className="toast-wrap" aria-live="polite" aria-atomic="true">
      <AnimatePresence>
        {toast ? (
          <motion.div
            key={toast.id}
            className={cn('toast', `toast-${toast.tone}`)}
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97, transition: { duration: 0.16 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            role={toast.tone === 'error' ? 'alert' : 'status'}
          >
            <span className="toast-icon">
              {toast.tone === 'success' ? <CheckCircle2 size={18} /> : toast.tone === 'error' ? <AlertCircle size={18} /> : <Info size={18} />}
            </span>
            <span className="toast-text">{toast.message}</span>
            <button type="button" className="toast-close" onClick={onDismiss} aria-label="关闭提示">
              <X size={15} />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export function TaskPill({ task, onCancel }: { task: TaskState | null; onCancel: () => void }) {
  return (
    <AnimatePresence>
      {task ? (
        <motion.div
          className="task-pill"
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.97, transition: { duration: 0.16 } }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          role="status"
          aria-live="polite"
        >
          <span className="task-pill-icon">
            <LoaderCircle size={20} className="spin" />
          </span>
          <div className="task-pill-main">
            <div className="task-pill-head">
              <strong>{task.label}</strong>
              {task.progress !== null ? <span>{Math.round(Math.max(0, Math.min(1, task.progress)) * 100)}%</span> : null}
            </div>
            <span className="task-pill-detail">{task.detail}</span>
            {task.progress !== null ? (
              <div className="progress-track">
                <span style={{ width: `${Math.round(Math.max(0.02, Math.min(1, task.progress)) * 100)}%` }} />
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-secondary btn-sm task-pill-cancel" onClick={onCancel}>
            取消
          </button>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
