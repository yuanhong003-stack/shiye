import { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Cloud,
  Download,
  FileUp,
  FolderOpen,
  KeyRound,
  Lightbulb,
  ListChecks,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import type { ActiveReviewSession, AuthUser, StudySet } from '../types';
import { TYPE_LABEL, TYPE_ORDER, getStats, type DeckFilter } from '../lib/decks';
import { formatDate, greetingForNow } from '../lib/utils';
import { ProgressRing } from './ui';

interface Props {
  set: StudySet;
  apiReady: boolean;
  cloudConfigured: boolean;
  user: AuthUser | null;
  resumeSession: ActiveReviewSession | null;
  onContinueReview: () => void;
  onOpenQuestionBank: () => void;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenLibrary: () => void;
  onOpenKnowledge: () => void;
  onOpenSettings: () => void;
  onStartReview: (filter: DeckFilter) => void;
  onOpenExport: () => void;
  onOpenSetSheet: () => void;
}

export function HomePage({
  set,
  apiReady,
  cloudConfigured,
  user,
  resumeSession,
  onContinueReview,
  onOpenQuestionBank,
  onOpenAuth,
  onOpenLibrary,
  onOpenKnowledge,
  onOpenSettings,
  onStartReview,
  onOpenExport,
  onOpenSetSheet
}: Props) {
  const stats = useMemo(() => getStats(set.questions), [set.questions]);
  const { hello, note } = greetingForNow();
  const dateText = useMemo(
    () =>
      new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date()),
    []
  );
  const hasQuestions = stats.total > 0;
  const dueLane = stats.due > 0;
  const masteryRatio = stats.total ? stats.mastered / stats.total : 0;
  const reviewAction = () => onStartReview(dueLane ? 'due' : 'all');
  const resumeTotal = resumeSession?.questionIds.length ?? 0;
  const resumePosition = resumeSession ? Math.min(resumeSession.index + 1, resumeTotal) : 0;
  const canResume = Boolean(resumeSession && resumeTotal > 0 && resumeSession.index < resumeTotal);

  return (
    <div className="page home-page">
      <header className="home-head">
        <div>
          <p className="eyebrow">{dateText}</p>
          <h1 className="greeting">{hello}</h1>
          <p className="page-sub">{note}</p>
        </div>
        <button type="button" className="set-pill" onClick={onOpenSetSheet} aria-label="切换资料集">
          <span className="set-pill-dot" aria-hidden="true" />
          <span className="set-pill-name">{set.title || '未命名资料集'}</span>
          <ChevronDown size={15} />
        </button>
      </header>

      {cloudConfigured && !user ? (
        <section className="sync-banner" aria-label="云同步">
          <span className="sync-banner-icon">
            <Cloud size={19} />
          </span>
          <div className="sync-banner-text">
            <strong>登录后跨设备同步</strong>
            <span>登录后，手机和电脑自动同步学习记录。</span>
          </div>
          <button type="button" className="sync-banner-action" onClick={() => onOpenAuth('login')}>
            登录 / 注册
          </button>
        </section>
      ) : null}

      {!apiReady ? (
        <div className="notice notice-warn">
          <div className="notice-icon">
            <KeyRound size={18} />
          </div>
          <div className="notice-text">
            <strong>还差一步：连接你的 AI</strong>
            <span>填写 API Key 后即可使用 AI 解析、总结和出题。</span>
          </div>
          <button type="button" className="notice-action" onClick={onOpenSettings}>
            去设置
          </button>
        </div>
      ) : null}

      {!hasQuestions ? (
        <>
          <section className="card welcome-card">
            <div className="welcome-art" aria-hidden="true">
              <div className="paper p1" />
              <div className="paper p2" />
              <div className="paper p3">
                <BookOpen size={26} />
              </div>
            </div>
            <h2>从一份资料开始</h2>
            <p className="welcome-copy">
              导入题库、课件或讲义。已经有题目的，交给 AI 补充知识点与解析；只有讲义，就按难度自动出题。
            </p>
            <div className="welcome-steps">
              <div className="welcome-step">
                <span className="step-index">01</span>
                <div>
                  <strong>导入资料</strong>
                  <span>PDF、PPT、Word、图片、表格，或直接粘贴文字</span>
                </div>
              </div>
              <div className="welcome-step">
                <span className="step-index">02</span>
                <div>
                  <strong>AI 整理</strong>
                  <span>解析原题，或按简单 / 中等 / 困难生成题目</span>
                </div>
              </div>
              <div className="welcome-step">
                <span className="step-index">03</span>
                <div>
                  <strong>卡片复习与导出</strong>
                  <span>安静地翻卡片，把填空、简答和知识点导出成文档</span>
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-primary btn-block" onClick={onOpenLibrary}>
              <FileUp size={18} />
              去导入第一份资料
            </button>
            <p className="welcome-foot">
              <Sparkles size={14} />
              资料和 API Key 都只保存在这台设备的浏览器里
            </p>
          </section>

          {set.sources.length > 0 ? (
            <section className="card sources-preview">
              <div className="section-head">
                <div>
                  <p className="section-kicker">已导入</p>
                  <h3>{set.sources.length} 份资料等待处理</h3>
                </div>
                <button type="button" className="text-btn" onClick={onOpenLibrary}>
                  去处理 <ArrowRight size={15} />
                </button>
              </div>
              <SourceMiniList set={set} />
            </section>
          ) : null}
        </>
      ) : (
        <>
          <section className="card hero-card">
            <div className="hero-glow" aria-hidden="true" />
            <div className="hero-top">
              <div className="hero-info">
                <p className="section-kicker">当前进度</p>
                <h2>{stats.mastered === stats.total ? '全部题目已掌握' : dueLane ? `还有 ${stats.due} 题待巩固` : '可以用全部题目再复习一遍'}</h2>
                <p className="hero-sub">
                  <span className="hero-sub-item">已掌握 {stats.mastered} / {stats.total} 题</span>
                  {stats.fuzzy > 0 ? <span className="hero-sub-item">模糊 {stats.fuzzy} 题</span> : null}
                  {stats.unfamiliar > 0 ? <span className="hero-sub-item">未掌握 {stats.unfamiliar} 题</span> : null}
                </p>
                {canResume ? (
                  <p className="hero-resume-note">上次复习到第 {resumePosition} / {resumeTotal} 题</p>
                ) : null}
              </div>
              <ProgressRing value={masteryRatio} size={92} />
            </div>
            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary hero-main-btn"
                onClick={canResume ? onContinueReview : reviewAction}
              >
                <BookOpen size={18} />
                {canResume ? `继续上次复习 · ${resumePosition} / ${resumeTotal}` : dueLane ? `开始复习 · ${stats.due} 题` : '再复习一遍 · 全部'}
                <ArrowRight size={17} />
              </button>
            </div>
            <div className="hero-links">
              <button type="button" className="chip-btn" onClick={onOpenQuestionBank}>
                <ListChecks size={13} />
                选择题库
              </button>
              {canResume ? (
                <button type="button" className="chip-btn" onClick={reviewAction}>
                  <RotateCcw size={13} />
                  重新开始
                </button>
              ) : dueLane ? (
                <button type="button" className="chip-btn" onClick={() => onStartReview('all')}>
                  全部 {stats.total} 题
                </button>
              ) : null}
              {stats.wrong > 0 ? (
                <button type="button" className="chip-btn" onClick={() => onStartReview('wrong')}>
                  <RotateCcw size={13} />
                  错题重练 {stats.wrong}
                </button>
              ) : null}
              {!canResume && stats.due === 0 && stats.wrong === 0 ? (
                <button type="button" className="chip-btn" onClick={onOpenLibrary}>
                  <FileUp size={13} />
                  继续添加题目
                </button>
              ) : null}
            </div>
          </section>

          <section className="quick-grid" aria-label="快捷操作">
            <button type="button" className="quick-card" onClick={onOpenLibrary}>
              <span className="quick-icon">
                <FileUp size={20} />
              </span>
              <span className="quick-title">添加资料</span>
              <span className="quick-sub">导入或继续出题</span>
            </button>
            <button type="button" className="quick-card" onClick={onOpenKnowledge}>
              <span className="quick-icon quick-icon-warm">
                <Lightbulb size={20} />
              </span>
              <span className="quick-title">知识点</span>
              <span className="quick-sub">{set.notes.length ? `${set.notes.length} 篇手册` : '详细 / 简略总结'}</span>
            </button>
            <button type="button" className="quick-card" onClick={onOpenExport}>
              <span className="quick-icon quick-icon-blue">
                <Download size={20} />
              </span>
              <span className="quick-title">导出文档</span>
              <span className="quick-sub">Word / PDF</span>
            </button>
          </section>

          <div className="home-insights">
            <section className="card breakdown-card">
              <div className="section-head">
                <div>
                  <p className="section-kicker">题型分布</p>
                  <h3>四种题型，掌握得怎么样</h3>
                </div>
                <span className="soft-badge">{stats.total} 题</span>
              </div>
              <div className="breakdown-list">
                {TYPE_ORDER.map((type) => {
                  const row = stats.byType[type];
                  const pct = row.total ? row.mastered / row.total : 0;
                  return (
                    <div className="breakdown-row" key={type}>
                      <div className="breakdown-label">
                        <span className={`type-mark type-${type}`}>{TYPE_LABEL[type].slice(0, 1)}</span>
                        <span>{TYPE_LABEL[type]}</span>
                      </div>
                      <div className="breakdown-bar" aria-hidden="true">
                        <span style={{ width: `${Math.round(pct * 100)}%` }} />
                      </div>
                      <div className="breakdown-num">
                        <strong>{row.total}</strong>
                        <span>题</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="card sources-preview">
              <div className="section-head">
                <div>
                  <p className="section-kicker">资料库</p>
                  <h3>{set.sources.length} 份资料 · 更新于 {formatDate(set.updatedAt)}</h3>
                </div>
                <button type="button" className="text-btn" onClick={onOpenLibrary}>
                  管理 <ArrowRight size={15} />
                </button>
              </div>
              <SourceMiniList set={set} />
            </section>
          </div>

          <p className="home-footnote">
            <Sparkles size={14} />
            AI 生成的解析和题目可能存在疏漏，关键内容可在「知识点」中编辑核对
          </p>
        </>
      )}
    </div>
  );
}

function SourceMiniList({ set }: { set: StudySet }) {
  const items = set.sources.slice(0, 3);
  if (!items.length) {
    return (
      <div className="mini-empty">
        <FolderOpen size={17} />
        还没有资料。导入 PDF、PPT、Word、图片，或直接粘贴文字。
      </div>
    );
  }
  return (
    <div className="mini-list">
      {items.map((doc) => (
        <div className="mini-row" key={doc.id}>
          <span className={`file-badge ext-${doc.ext || 'txt'}`}>{(doc.ext || 'txt').toUpperCase().slice(0, 4)}</span>
          <span className="mini-name">{doc.name}</span>
          <span className="mini-meta">{doc.chars.toLocaleString()} 字</span>
        </div>
      ))}
      {set.sources.length > 3 ? <div className="mini-more">还有 {set.sources.length - 3} 份资料…</div> : null}
    </div>
  );
}
