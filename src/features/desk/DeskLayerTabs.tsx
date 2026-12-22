import type { AppRoute } from '../../types';
import { cn } from '../../lib/utils';

interface Props {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenSettings: () => void;
}

const LAYERS: Array<{ id: AppRoute; label: string }> = [
  { id: 'home', label: '今日卡' },
  { id: 'bank', label: '索引' },
  { id: 'library', label: '资料' },
  { id: 'knowledge', label: '笔记' }
];

/** Paper index tabs that stick out of the active subject card's edge. */
export function DeskLayerTabs({ route, onNavigate, onOpenSettings }: Props) {
  return (
    <>
      <nav className="desk-layer-tabs" aria-label="卡片夹层">
        {LAYERS.map((layer, idx) => (
          <button
            key={layer.id}
            type="button"
            className={cn('layer-tab', route === layer.id && 'is-active')}
            onClick={() => onNavigate(layer.id)}
            aria-current={route === layer.id ? 'page' : undefined}
          >
            <span className="layer-tab-idx mono">{String(idx + 1).padStart(2, '0')}</span>
            <span>{layer.label}</span>
          </button>
        ))}
        <button
          type="button"
          className={cn('layer-tab layer-tab-settings', route === 'settings' && 'is-active')}
          onClick={onOpenSettings}
          aria-current={route === 'settings' ? 'page' : undefined}
        >
          <span className="layer-tab-idx mono">05</span>
          <span>设置</span>
        </button>
      </nav>

      <div className="desk-brand" aria-label="拾叶 · Study Room">
        <button type="button" className="desk-brand-main" onClick={() => onNavigate('home')}>
          <strong>拾叶</strong>
          <span className="desk-brand-slash">/</span>
          <span className="desk-brand-meta mono">STUDY ROOM</span>
        </button>
        <button
          type="button"
          className={cn('desk-setting-stamp', route === 'settings' && 'is-active')}
          onClick={onOpenSettings}
        >
          <span className="mono">05</span> 设置
        </button>
      </div>
    </>
  );
}
