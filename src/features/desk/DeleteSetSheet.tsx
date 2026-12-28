import { Trash2, TriangleAlert } from 'lucide-react';
import type { StudySet } from '../../types';
import { Sheet } from '../../components/ui';

interface Props {
  set: StudySet;
  isCurrent: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmation sheet for deleting a subject (study set) from the long desk. */
export function DeleteSetSheet({ set, isCurrent, onCancel, onConfirm }: Props) {
  const title = set.title || '未命名资料集';
  return (
    <Sheet
      title="删除科目"
      subtitle="长按删除 · 请确认"
      onClose={onCancel}
      footer={
        <div className="delete-set-foot">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            取消
          </button>
          <button type="button" className="btn btn-danger delete-set-confirm" onClick={onConfirm}>
            <Trash2 size={16} />
            确认删除
          </button>
        </div>
      }
    >
      <div className="delete-set-hero">
        <span className="delete-set-mark" aria-hidden="true">
          <Trash2 size={24} />
        </span>
        <div>
          <h3>删除「{title}」？</h3>
          <p>
            {isCurrent
              ? '这是当前正在看的科目，删除后会自动切到长桌上的下一摞卡片。'
              : '这一摞卡片会从长桌上移走，其他科目不受影响。'}
          </p>
        </div>
      </div>

      <div className="delete-set-stats mono">
        <span>
          <b>{String(set.questions.length).padStart(2, '0')}</b> 道题
        </span>
        <span>
          <b>{String(set.sources.length).padStart(2, '0')}</b> 份资料
        </span>
        <span>
          <b>{String(set.notes.length).padStart(2, '0')}</b> 条笔记
        </span>
      </div>

      {set.reviewSession ? (
        <p className="delete-set-progress">包含未完成的复习进度，也会一并删除。</p>
      ) : null}

      <p className="delete-set-warning">
        <TriangleAlert size={14} />
        删除后无法恢复；登录账号时会同步删除云端记录。
      </p>
    </Sheet>
  );
}
