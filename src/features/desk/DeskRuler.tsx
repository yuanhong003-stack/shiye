import { useEffect, useRef } from 'react';
import type { StudySet } from '../../types';
import { getStats } from '../../lib/decks';
import { cn } from '../../lib/utils';
import { LongPressButton } from './LongPressButton';

interface Props {
  sets: StudySet[];
  currentId: string;
  onSelect: (id: string) => void;
  onManage: () => void;
  onOpenOverview: () => void;
  onRequestDelete: (set: StudySet) => void;
}

/**
 * The long desk's measuring ruler: every subject is a tick along the table.
 * It replaces the old sidebar / tab bar and stays out of the page content's way.
 */
export function DeskRuler({ sets, currentId, onSelect, onManage, onOpenOverview, onRequestDelete }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = trackRef.current?.querySelector<HTMLElement>('.ruler-tick.is-active');
    if (!active) return;
    const track = trackRef.current;
    if (!track || track.scrollWidth <= track.clientWidth + 4) return;
    const left = active.offsetLeft - track.clientWidth / 2 + active.clientWidth / 2;
    track.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }, [currentId, sets.length]);

  return (
    <header className="desk-ruler" aria-label="长桌科目刻度">
      <div className="desk-ruler-track" ref={trackRef}>
        {sets.map((set, idx) => {
          const active = set.id === currentId;
          const due = getStats(set.questions).due;
          return (
            <LongPressButton
              key={set.id}
              className={cn('ruler-tick', active && 'is-active')}
              onPress={() => onSelect(set.id)}
              onLongPress={() => onRequestDelete(set)}
              aria-current={active ? 'true' : undefined}
              title={`${set.title || '未命名资料集'} · 长按删除`}
            >
              <span className="ruler-tick-num mono">{String(idx + 1).padStart(2, '0')}</span>
              <span className="ruler-tick-name">{set.title || '未命名资料集'}</span>
              {active ? (
                <span className="ruler-tick-meta mono">今日 · {due > 0 ? `${due} 张` : '已掌握'}</span>
              ) : null}
            </LongPressButton>
          );
        })}
        <button type="button" className="ruler-add" onClick={onManage} title="新建 / 管理资料集" aria-label="新建或管理资料集">
          <span className="ruler-add-plus">＋</span>
          <span>新建</span>
        </button>
      </div>
      <button
        type="button"
        className="ruler-overview"
        onClick={onOpenOverview}
        title="缩远看整张长桌"
        aria-label="缩远查看整张长桌与全部科目"
      >
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="5.5" y="5.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
        <span>长桌总览</span>
      </button>
    </header>
  );
}
