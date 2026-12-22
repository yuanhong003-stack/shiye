import { BookOpen, FolderOpen, Home, ListChecks, Settings } from 'lucide-react';
import type { AppRoute } from '../types';
import { cn } from '../lib/utils';

const NAV_ITEMS: Array<{ id: AppRoute; label: string; hint: string; icon: typeof Home }> = [
  { id: 'home', label: '书桌', hint: '今天复习什么', icon: Home },
  { id: 'bank', label: '题库', hint: '筛选与选题练习', icon: ListChecks },
  { id: 'library', label: '资料', hint: '导入与 AI 出题', icon: FolderOpen },
  { id: 'knowledge', label: '知识点', hint: '总结与重点记忆', icon: BookOpen },
  { id: 'settings', label: '设置', hint: '账号、API 与数据', icon: Settings }
];

export function Sidebar({ route, onNavigate }: { route: AppRoute; onNavigate: (route: AppRoute) => void }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">拾</span>
        <div>
          <strong>拾页</strong>
          <span>期末复习</span>
        </div>
      </div>
      <nav className="sidebar-nav" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={cn('nav-btn', route === item.id && 'is-active')}
              onClick={() => onNavigate(item.id)}
              aria-current={route === item.id ? 'page' : undefined}
            >
              <Icon size={19} />
              <span className="nav-btn-text">
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </span>
            </button>
          );
        })}
      </nav>
      <div className="sidebar-foot">
        <span className="sidebar-foot-dot" />
        本地优先 · 数据留在浏览器
      </div>
    </aside>
  );
}

export function TabBar({ route, onNavigate }: { route: AppRoute; onNavigate: (route: AppRoute) => void }) {
  return (
    <nav className="tabbar" aria-label="底部导航">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className={cn('tab-item', route === item.id && 'is-active')}
            onClick={() => onNavigate(item.id)}
            aria-current={route === item.id ? 'page' : undefined}
          >
            <Icon size={21} strokeWidth={route === item.id ? 2.3 : 1.9} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
