import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import { Cloud, Download } from 'lucide-react';
import type { ActiveReviewSession, AuthUser, StudySet } from '../../types';
import { buildDeck, getStats, type DeckFilter, typeLabel } from '../../lib/decks';
import { cn } from '../../lib/utils';
import { FocusDial, type FocusTimerController } from './FocusDial';
import { LongPressButton } from './LongPressButton';

interface Props {
  set: StudySet;
  /** 1-based position of this subject on the long desk ruler. */
  index: number;
  apiReady: boolean;
  cloudConfigured: boolean;
  user: AuthUser | null;
  resumeSession: ActiveReviewSession | null;
  focusTimer: FocusTimerController;
  onOpenAuth: (mode?: 'login' | 'register') => void;
  onOpenSettings: () => void;
  onOpenLibrary: () => void;
  onOpenKnowledge: () => void;
  onOpenBank: () => void;
  onStartReview: (filter: DeckFilter) => void;
  onContinueReview: () => void;
  onOpenSetSheet: () => void;
  onOpenExport: () => void;
  /** Move to the neighbouring subject on the long desk (+1 right / -1 left). */
  onSelectDelta: (delta: number) => void;
  onOpenOverview: () => void;
  /** Long press on the subject title asks to delete this subject. */
  onRequestDelete: () => void;
}

const PERIODS = {
  early: { word: '清晨', en: 'EARLY MORNING' },
  morning: { word: '上午', en: 'MORNING' },
  noon: { word: '午间', en: 'NOON' },
  afternoon: { word: '午后', en: 'AFTERNOON' },
  evening: { word: '夜晚', en: 'EVENING' },
  night: { word: '深夜', en: 'NIGHT' }
};

function periodOf(hour: number) {
  if (hour >= 5 && hour < 9) return PERIODS.early;
  if (hour >= 9 && hour < 12) return PERIODS.morning;
  if (hour >= 12 && hour < 14) return PERIODS.noon;
  if (hour >= 14 && hour < 18) return PERIODS.afternoon;
  if (hour >= 18 && hour < 23) return PERIODS.evening;
  return PERIODS.night;
}

function clip(text: string, max = 92): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export function TodayDesk({
  set,
  index,
  apiReady,
  cloudConfigured,
  user,
  resumeSession,
  focusTimer,
  onOpenAuth,
  onOpenSettings,
  onOpenLibrary,
  onOpenKnowledge,
  onOpenBank,
  onStartReview,
  onContinueReview,
  onOpenSetSheet,
  onOpenExport,
  onSelectDelta,
  onOpenOverview,
  onRequestDelete
}: Props) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(id);
  }, []);

  // Touch gestures: swipe sideways to change subject, pinch in to zoom out to the long desk.
  const touchRef = useRef<{ x: number; y: number; dist: number; pinchLatched: boolean; at: number } | null>(null);
  const distanceOf = (t: TouchEvent) => {
    const [a, b] = [t.touches[0], t.touches[1]];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchRef.current = { x: t.clientX, y: t.clientY, dist: 0, pinchLatched: false, at: Date.now() };
    } else if (e.touches.length === 2) {
      if (!touchRef.current) {
        touchRef.current = { x: 0, y: 0, dist: distanceOf(e), pinchLatched: false, at: Date.now() };
      } else {
        touchRef.current.dist = distanceOf(e);
        touchRef.current.pinchLatched = false;
      }
    }
  };
  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const state = touchRef.current;
    if (!state || e.touches.length !== 2 || !state.dist || state.pinchLatched) return;
    const ratio = distanceOf(e) / state.dist;
    if (ratio < 0.8) {
      state.pinchLatched = true;
      onOpenOverview();
    }
  };
  const handleTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const state = touchRef.current;
    if (!state) return;
    if (e.touches.length === 0) {
      if (!state.pinchLatched && e.changedTouches.length === 1) {
        const t = e.changedTouches[0];
        const dx = t.clientX - state.x;
        const dy = t.clientY - state.y;
        const elapsed = Date.now() - state.at;
        if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6 && elapsed < 800) {
          onSelectDelta(dx < 0 ? 1 : -1);
        }
      }
      touchRef.current = null;
    } else if (e.touches.length === 1) {
      const t = e.touches[0];
      touchRef.current = { x: t.clientX, y: t.clientY, dist: 0, pinchLatched: state.pinchLatched, at: Date.now() };
    }
  };

  const stats = useMemo(() => getStats(set.questions), [set.questions]);
  const dueDeck = useMemo(() => buildDeck(set.questions, 'due'), [set.questions]);
  const resumeQuestion = useMemo(() => {
    if (!resumeSession) return null;
    const id = resumeSession.questionIds[resumeSession.index];
    return set.questions.find((q) => q.id === id) ?? null;
  }, [resumeSession, set.questions]);

  const previewQuestion = resumeQuestion ?? dueDeck[0] ?? set.questions[0] ?? null;
  const hasActiveSession = Boolean(resumeSession && resumeQuestion);
  const sessionPosition = hasActiveSession && resumeSession ? Math.min(resumeSession.index + 1, resumeSession.questionIds.length) : 1;
  const sessionTotal = hasActiveSession && resumeSession ? resumeSession.questionIds.length : stats.due || set.questions.length;

  const period = periodOf(now.getHours());
  const hour = String(now.getHours()).padStart(2, '0');
  const minute = String(now.getMinutes()).padStart(2, '0');
  const dateCode = `${now.getMonth() + 1}.${String(now.getDate()).padStart(2, '0')}`;
  const subjectCode = String(index).padStart(2, '0');
  const title = set.title || '未命名资料集';
  const titleSizeClass = title.length > 9 ? 'is-long' : title.length > 5 ? 'is-mid' : '';
  const dueLabel = stats.due > 0 ? `${String(stats.due).padStart(2, '0')} 张待巩固` : stats.total > 0 ? '全部已掌握' : '等待第一张卡';

  const whereText = !previewQuestion
    ? '桌面上还没有卡片'
    : hasActiveSession
      ? `上次停在 · ${previewQuestion.knowledgePoint || '继续复习'}`
      : stats.due > 0
        ? `今日待巩固 · ${stats.due} 张`
        : stats.total > 0
          ? `再复习一遍 · 已掌握 ${stats.mastered} / ${stats.total}`
          : '等待第一张卡';

  const primaryAction = previewQuestion
    ? hasActiveSession
      ? onContinueReview
      : () => onStartReview(stats.due > 0 ? 'due' : 'all')
    : onOpenLibrary;
  const primaryLabel = previewQuestion ? (hasActiveSession ? '继续复习' : '翻面核对') : '去资料页';

  const notePreview = useMemo(() => {
    if (set.notes.length > 0) {
      const note = set.notes[0];
      return { title: note.title, body: clip(note.brief || note.detailed || '还没有写正文。'), meta: `${set.notes.length} 张笔记纸` };
    }
    const q = set.questions.find((item) => item.briefSummary || item.detailedSummary || item.knowledgePoint);
    if (q) {
      return {
        title: q.knowledgePoint || '知识点',
        body: clip(q.briefSummary || q.detailedSummary || '还没有展开的笔记。'),
        meta: '来自卡片背面'
      };
    }
    return null;
  }, [set.notes, set.questions]);

  return (
    <div
      className="today-desk"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      <p className="mobile-desk-hint" aria-hidden="true">
        左右滑动换科目 <i>·</i> 双指缩远看长桌
      </p>
      <div className="today-ambient" aria-hidden="true">
        <span className="mono">LONG DESK / {hour}:{minute} / {period.en}</span>
        <span className="mono">LIGHT POOL · TODAY</span>
      </div>

      <div className="desk-status">
        {cloudConfigured && !user ? (
          <button type="button" className="desk-status-chip" onClick={() => onOpenAuth('login')}>
            <Cloud size={12} />
            登录同步
          </button>
        ) : null}
        {user ? (
          <button type="button" className="desk-status-chip" onClick={onOpenSettings} title="账号与同步">
            <Cloud size={12} />
            {user.username}
          </button>
        ) : null}
        <button
          type="button"
          className={cn('desk-status-chip', !apiReady && 'is-warn')}
          onClick={onOpenSettings}
          title="AI 接口设置"
        >
          {apiReady ? 'AI 就绪' : '未配置 AI'}
        </button>
        <button type="button" className="desk-status-chip" onClick={onOpenExport} title="导出复习文档">
          <Download size={12} />
          导出
        </button>
      </div>

      {/* Note sheet — knowledge notes unfolded from card backs */}
      <button type="button" className="desk-note" onClick={onOpenKnowledge} aria-label="打开知识点与笔记纸">
        <span className="desk-note-clip" aria-hidden="true" />
        <span className="desk-note-kicker mono">
          <span><b>NOTE</b> / 笔记纸</span>
          <span>{notePreview?.meta ?? '空白'}</span>
        </span>
        <span className="desk-note-title">{notePreview ? notePreview.title : '还没有笔记纸'}</span>
        <span className="desk-note-body">
          {notePreview ? notePreview.body : '把卡背的知识点展开，就会留在这张桌面上。'}
        </span>
        <span className="desk-note-hl" aria-hidden="true" />
        <span className="desk-note-foot mono">
          <span>知识点手册</span>
          <span>翻开 →</span>
        </span>
        <span className="desk-sticker zh">笔记纸 · 点击翻开</span>
      </button>

      {/* Today's card stack */}
      <div className="today-stack">
        <span className="today-pile-tab mono">
          <span>{subjectCode}</span>
          <span>·</span>
          <span>TODAY'S PILE</span>
          <span>{dueLabel}</span>
        </span>
        <div className="today-sheet-back b2" aria-hidden="true" />
        <div className="today-sheet-back b1" aria-hidden="true" />

        <article className="today-card">
          <span className="today-ribbon" aria-hidden="true" />
          <div className="today-meta mono">
            <span>SUBJECT / {subjectCode}</span>
            <span>{dateCode}</span>
          </div>
          <LongPressButton
            className="today-title-btn"
            onPress={onOpenSetSheet}
            onLongPress={onRequestDelete}
            pressingTip="继续按住，删除这一科"
            title="点击切换或管理资料集 · 长按删除这一科"
          >
            <h1 className={cn('today-title', titleSizeClass)}>{title}</h1>
          </LongPressButton>
          <div className="today-hairline" />
          <div className="today-where">
            <i aria-hidden="true" />
            <span>{period.word}好 · {whereText}</span>
          </div>

          {previewQuestion ? (
            <>
              <div className="today-question">
                <div className="today-q-meta mono">
                  <span>{typeLabel(previewQuestion)}</span>
                  <span>{previewQuestion.knowledgePoint}</span>
                </div>
                <p className="today-q-stem">{previewQuestion.stem}</p>
              </div>

              <div className="today-card-actions">
                <button type="button" className="today-flip-link" onClick={primaryAction}>
                  {primaryLabel} <span aria-hidden="true">↗</span>
                </button>
                {hasActiveSession ? (
                  <button
                    type="button"
                    className="today-text-action"
                    onClick={() => onStartReview(stats.due > 0 ? 'due' : 'all')}
                  >
                    重新开始
                  </button>
                ) : (
                  <button type="button" className="today-text-action" onClick={onOpenBank}>
                    去索引选题
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="today-question today-question-empty">
              <p className="today-q-stem">
                桌面上还没有卡片。
                <br />
                把资料放进誊印机，或粘贴一段讲义开始。
              </p>
              <div className="today-card-actions">
                <button type="button" className="today-flip-link" onClick={onOpenLibrary}>
                  去资料页 <span aria-hidden="true">↗</span>
                </button>
                <button type="button" className="today-text-action" onClick={onOpenSettings}>
                  先连接 AI
                </button>
              </div>
            </div>
          )}

          <span className="today-fold" aria-hidden="true" />
        </article>

        <span className="today-stack-caption mono">
          CARD {String(sessionPosition).padStart(2, '0')} / {String(sessionTotal || 0).padStart(2, '0')} · 翻面看答案，左右滑动评分
        </span>
      </div>

      {/* Focus timer dial */}
      <div className="today-timer-cell">
        <FocusDial timer={focusTimer} />
      </div>

      {/* Folder + AI press */}
      <div className="today-right">
        <button type="button" className="desk-folder" onClick={onOpenLibrary} aria-label="打开资料夹">
          <span className="desk-folder-tab mono">资料夹 · SOURCES</span>
          <span className="desk-folder-paper p3" aria-hidden="true" />
          <span className="desk-folder-paper p2" aria-hidden="true" />
          <span className="desk-folder-paper p1">
            <span className="desk-folder-pdf">{set.sources[0]?.name ?? '还没有资料纸'}</span>
            <span className="desk-folder-meta mono">
              {set.sources.length > 0 ? `${set.sources.length} 份 · 共 ${set.sources.reduce((sum, s) => sum + s.chars, 0).toLocaleString()} 字` : 'PDF · PPTX · DOCX · 图片'}
            </span>
            <span className="desk-folder-lines" aria-hidden="true"><i /><i /><i /></span>
          </span>
          <span className="desk-folder-body">
            <span className="desk-folder-label">
              <strong>资料夹</strong>
              <em className="mono">SOURCES / {title}</em>
            </span>
            <span className="desk-folder-count mono">{set.sources.length} 份</span>
          </span>
          <span className="desk-sticker">拖出资料纸 → 放到誊印机</span>
        </button>

        <button type="button" className="desk-press" onClick={onOpenLibrary} aria-label="打开 AI 誊印机与资料导入">
          <span className="desk-press-feed" aria-hidden="true" />
          <span className="desk-press-body">
            <span className="desk-press-top">
              <span className="desk-press-title">
                <strong>AI 誊印机</strong>
                <span className="mono">BLUEPRINT PRESS</span>
              </span>
              <i className="desk-press-led" aria-hidden="true" />
            </span>
            <span className="desk-press-slot" aria-hidden="true" />
            <span className="desk-press-card" aria-hidden="true">
              <span className="mono">NEW CARD · {set.questions.length + 1}</span>
              <b>{clip(title, 12)} · 新题</b>
              <i />
            </span>
            <span className="desk-press-stamps" aria-hidden="true">
              <span>解析</span>
              <span className="is-on">出题</span>
              <span>笔记</span>
            </span>
          </span>
          <span className="desk-sticker zh">放资料 → 盖一枚章 → 取新卡</span>
        </button>
      </div>
    </div>
  );
}
