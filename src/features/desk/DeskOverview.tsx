import { useEffect, useRef } from 'react';
import type { AppRoute, StudySet } from '../../types';
import { getStats } from '../../lib/decks';
import { cn } from '../../lib/utils';
import { SubjectMark } from './SubjectMark';
import { LongPressButton } from './LongPressButton';

interface Props {
  sets: StudySet[];
  currentId: string;
  onSelect: (id: string) => void;
  onOpenLayer: (route: AppRoute) => void;
  onManage: () => void;
  onRequestDelete: (set: StudySet) => void;
  onClose: () => void;
}

const DRAWERS: Array<{ route: AppRoute; label: string; meta: string }> = [
  { route: 'library', label: 'SOURCES', meta: '资料夹 · 导入与誊印' },
  { route: 'bank', label: 'INDEX', meta: '题库索引 · 选题复习' },
  { route: 'knowledge', label: 'NOTES', meta: '知识点 · 笔记纸' }
];

/** Zoomed-out view of the whole long desk. Pick a subject pile or open a drawer. */
export function DeskOverview({ sets, currentId, onSelect, onOpenLayer, onManage, onRequestDelete, onClose }: Props) {
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [currentId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="overview-overlay" role="dialog" aria-modal="true" aria-label="整张长桌总览">
      <header className="overview-head">
        <span className="overview-head-title mono">
          LONG DESK <i>/</i> 总览 <b>∞</b>
        </span>
        <span className="overview-head-hint mono">点按进入 · 长按科目卡堆删除</span>
        <button type="button" className="overview-close" onClick={onClose}>
          <span className="mono">ESC</span> 收起
        </button>
      </header>

      <p className="overview-mobile-hint mono" aria-hidden="true">点按进入 <i>·</i> 长按科目卡堆删除</p>

      <div className="overview-table" aria-hidden="true" />
      <div className="overview-lamp" aria-hidden="true" />

      <div className="overview-scroll">
        <div className="overview-track">
          {sets.map((set, idx) => {
            const active = set.id === currentId;
            const stats = getStats(set.questions);
            const num = String(idx + 1).padStart(2, '0');
            const title = set.title || '未命名资料集';
            const stamp = new Date(set.updatedAt || set.createdAt || Date.now());
            const dateCode = `${stamp.getMonth() + 1}.${String(stamp.getDate()).padStart(2, '0')}`;
            return (
              <LongPressButton
                key={set.id}
                ref={active ? activeRef : undefined}
                className={cn('ov-zone', active && 'is-active', `tilt-${idx % 4}`)}
                onPress={() => onSelect(set.id)}
                onLongPress={() => onRequestDelete(set)}
                pressingTip="继续按住，删除这一科"
                aria-current={active ? 'true' : undefined}
                title={`${title} · 长按删除科目`}
              >
                <span className="ov-stack" aria-hidden="true">
                  <span className="ov-back b2" />
                  <span className="ov-back b1" />
                  {active ? <span className="ov-today mono">{num} · TODAY / 今日灯下</span> : null}
                  <span className="ov-card">
                    <span className="ov-card-meta mono">
                      <span>SUBJECT / {num}</span>
                      <span>{dateCode}</span>
                    </span>
                    <span className={cn('ov-card-title', title.length > 7 && 'is-long')}>{title}</span>
                    <span className="ov-art">
                      <SubjectMark title={title} index={idx} />
                    </span>
                    <span className="ov-card-foot mono">
                      <span>
                        {stats.mastered} / {String(stats.total).padStart(2, '0')}
                      </span>
                      <span>
                        待复习 <b>{String(stats.due).padStart(2, '0')}</b>
                      </span>
                    </span>
                    {active ? <span className="ov-dogear" aria-hidden="true" /> : null}
                  </span>
                </span>
                <span className="ov-label">
                  <span className="ov-label-main">
                    <span className="mono">{num}</span>
                    {title}
                  </span>
                  <em className="mono">
                    {active ? '今日灯下' : stats.due > 0 ? `${stats.due} 张待巩固` : stats.total > 0 ? '已全部掌握' : '空白科目'}
                  </em>
                </span>
              </LongPressButton>
            );
          })}

          <button type="button" className="ov-zone ov-zone-add" onClick={onManage}>
            <span className="ov-stack">
              <span className="ov-card ov-card-add">
                <span className="ov-add-plus">＋</span>
                <span className="ov-add-label">新建科目</span>
                <span className="ov-add-sub mono">NEW SUBJECT</span>
              </span>
            </span>
            <span className="ov-label">
              <span className="ov-label-main">放一摞新卡片</span>
              <em className="mono">新建 / 重命名 / 删除资料集</em>
            </span>
          </button>
        </div>
      </div>

      <footer className="overview-drawers" aria-label="桌下抽屉">
        {DRAWERS.map((d) => (
          <button key={d.route} type="button" className="ov-drawer" onClick={() => onOpenLayer(d.route)}>
            <span className="ov-drawer-label mono">{d.label}</span>
            <span className="ov-drawer-meta">{d.meta}</span>
          </button>
        ))}
      </footer>
    </div>
  );
}
