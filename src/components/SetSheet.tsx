import { useState } from 'react';
import { BookOpen, Check, Plus, Save, Trash2 } from 'lucide-react';
import type { StudySet, ToastTone } from '../types';
import { cn, formatDate } from '../lib/utils';
import { Sheet } from './ui';

interface Props {
  sets: StudySet[];
  currentId: string;
  onSelect: (id: string) => void;
  onNew: (title: string) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onToast: (message: string, tone?: ToastTone) => void;
  onClose: () => void;
}

export function SetSheet({ sets, currentId, onSelect, onNew, onRename, onDelete, onToast, onClose }: Props) {
  const current = sets.find((s) => s.id === currentId) ?? sets[0];
  const [rename, setRename] = useState(current?.title ?? '');
  const [newTitle, setNewTitle] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const saveRename = () => {
    const title = rename.trim();
    if (!title) {
      onToast('资料集名称不能为空。', 'info');
      return;
    }
    if (title === current.title) return;
    onRename(current.id, title);
    onToast('已重命名资料集。', 'success');
  };

  const createSet = () => {
    const title = newTitle.trim() || `新资料集 ${sets.length + 1}`;
    onNew(title);
    setNewTitle('');
    onClose();
  };

  const others = sets.filter((s) => s.id !== current.id);

  if (!current) return null;

  return (
    <Sheet title="资料集" subtitle="每个资料集独立保存资料、题目和知识点" onClose={onClose}>
      <div className="set-current card-soft">
        <span className="field-label">当前资料集</span>
        <div className="set-rename-row">
          <input
            className="input"
            value={rename}
            onChange={(e) => setRename(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveRename();
            }}
            aria-label="当前资料集名称"
          />
          <button type="button" className="btn btn-secondary btn-sm" onClick={saveRename} disabled={!rename.trim() || rename.trim() === current.title}>
            <Save size={15} />
            重命名
          </button>
        </div>
        <p className="field-hint">
          {current.sources.length} 份资料 · {current.questions.length} 道题 · 更新于 {formatDate(current.updatedAt)}
        </p>
        <div className="set-danger-row">
          {!confirmDelete ? (
            <button
              type="button"
              className="text-btn text-btn-danger"
              onClick={() => {
                if (sets.length <= 1) {
                  onToast('至少保留一个资料集。', 'info');
                  return;
                }
                setConfirmDelete(true);
                window.setTimeout(() => setConfirmDelete(false), 4000);
              }}
            >
              <Trash2 size={14} />
              删除当前资料集
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setConfirmDelete(false);
                onDelete(current.id);
                onClose();
              }}
            >
              <Trash2 size={14} />
              再点一次确认删除（不可恢复）
            </button>
          )}
        </div>
      </div>

      {others.length > 0 ? (
        <div className="set-list-wrap">
          <span className="field-label">其他资料集</span>
          <div className="set-list">
            {others.map((s) => (
              <button
                type="button"
                className={cn('set-row', s.id === currentId && 'is-active')}
                key={s.id}
                onClick={() => {
                  onSelect(s.id);
                  onClose();
                }}
              >
                <span className="set-row-icon">
                  {s.id === currentId ? <Check size={16} /> : <BookOpen size={16} />}
                </span>
                <span className="set-row-main">
                  <strong>{s.title || '未命名资料集'}</strong>
                  <span>{s.questions.length} 道题 · 更新于 {formatDate(s.updatedAt)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="set-new-wrap">
        <span className="field-label">新建资料集</span>
        <div className="set-rename-row">
          <input
            className="input"
            placeholder="例如：操作系统期末"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') createSet();
            }}
            aria-label="新资料集名称"
          />
          <button type="button" className="btn btn-primary btn-sm" onClick={createSet}>
            <Plus size={16} />
            新建
          </button>
        </div>
        <p className="field-hint">例如按课程或考试科目分开建立资料集。</p>
      </div>
    </Sheet>
  );
}
