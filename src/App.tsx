import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import type {
  ApiSettings,
  AppRoute,
  AuthUser,
  CloudStudyData,
  GenerationOptions,
  Mastery,
  Question,
  ReviewSource,
  StudySet,
  SyncStatus,
  TaskState,
  ToastTone
} from './types';
import {
  DEFAULT_API_SETTINGS,
  clearApiSettingsLocal,
  createEmptySet,
  exportAllData,
  loadAllSets,
  loadApiSettings,
  loadAuthPromptDismissed,
  loadCurrentSetId,
  loadSummaryMode,
  loadTombstones,
  PROVIDER_PRESETS,
  removeSet,
  saveApiSettings,
  saveAuthPromptDismissed,
  saveCurrentSetId,
  saveSet,
  saveSummaryMode,
  saveTombstones
} from './lib/storage';
import {
  describeCloudError,
  fetchCloudSettings,
  fetchCloudState,
  getSessionUser,
  isCloudConfigured,
  pushCloudSettings,
  pushCloudState,
  signOutCloud
} from './lib/cloud';
import { cloudDataEqual, emptyCloudData, isEmptyStudySet, mergeCloudData } from './lib/sync';
import { isAbortError } from './lib/ai';
import { analyzeQuestionBank, generateKnowledgeNotes, generateQuestions, type ProgressCallback, type QuestionsTaskResult } from './lib/tasks';
import { applyRating, buildDeck, type DeckFilter } from './lib/decks';
import { dedupeQuestions, stemKey } from './lib/normalize';
import { LibraryPage } from './components/LibraryPage';
import { KnowledgePage } from './components/KnowledgePage';
import { SettingsPage } from './components/SettingsPage';
import { ExportModal } from './components/ExportModal';
import { QuestionEditor } from './components/QuestionEditor';
import { SetSheet } from './components/SetSheet';
import { AuthSheet } from './components/AuthSheet';
import { TaskPill, Toast, type ToastData } from './components/Feedback';
import { Review } from './features/review/Review';
import {
  createReviewSession,
  getResumableReviewSession,
  isSessionFinished,
  pauseReviewSession,
  reconcileReviewSession,
  recordSessionResult
} from './features/review/session';
import { QuestionBankPage } from './features/questions/QuestionBankPage';
import { DeskRuler } from './features/desk/DeskRuler';
import { DeskLayerTabs } from './features/desk/DeskLayerTabs';
import { TodayDesk } from './features/desk/TodayDesk';
import { FocusOverlay, useFocusTimer } from './features/desk/FocusDial';
import { DeskOverview } from './features/desk/DeskOverview';
import { DeleteSetSheet } from './features/desk/DeleteSetSheet';

interface TaskSpec {
  kind: TaskState['kind'];
  label: string;
  run: (
    signal: AbortSignal,
    onProgress: ProgressCallback
  ) => Promise<{ apply: (set: StudySet) => StudySet; message: string; warnings?: string[] }>;
}

export default function App() {
  const [sets, setSets] = useState<StudySet[]>([]);
  const setsRef = useRef<StudySet[]>([]);
  const [tombstones, setTombstones] = useState<Record<string, number>>({});
  const tombstonesRef = useRef<Record<string, number>>({});
  const [currentSetId, setCurrentSetId] = useState('');
  const currentIdRef = useRef('');
  const [api, setApi] = useState<ApiSettings>(() => loadApiSettings());
  const apiRef = useRef<ApiSettings>(api);
  const [summaryMode, setSummaryMode] = useState<'detailed' | 'brief'>(() => loadSummaryMode());
  const [route, setRoute] = useState<AppRoute>('home');
  const [loading, setLoading] = useState(true);
  const [task, setTask] = useState<TaskState | null>(null);
  const taskAbortRef = useRef<AbortController | null>(null);
  const runningRef = useRef(false);
  const bootedRef = useRef(false);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastIdRef = useRef(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editorId, setEditorId] = useState<string | null>(null);
  const [setSheetOpen, setSetSheetOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [deleteSetId, setDeleteSetId] = useState<string | null>(null);

  // Account and cloud sync state
  const [user, setUser] = useState<AuthUser | null>(null);
  const userRef = useRef<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(isCloudConfigured);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const focusTimer = useFocusTimer();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const initialSyncRef = useRef(false);
  const bootSyncDoneRef = useRef(false);
  const syncingRef = useRef(false);
  const syncQueuedRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const skipSyncEffectRef = useRef(false);
  const autoAuthCheckedRef = useRef(false);
  const syncNowRef = useRef<() => Promise<boolean>>(async () => false);

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, message, tone });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const setAuthUser = useCallback((next: AuthUser | null) => {
    userRef.current = next;
    setUser(next);
  }, []);

  const markTombstones = useCallback((ids: string[]) => {
    const now = Date.now();
    const next = { ...tombstonesRef.current };
    let changed = false;
    for (const id of ids) {
      if (!id) continue;
      const ts = Math.max(now, next[id] ?? 0);
      if (next[id] !== ts) {
        next[id] = ts;
        changed = true;
      }
    }
    if (!changed) return;
    tombstonesRef.current = next;
    saveTombstones(next);
    setTombstones(next);
  }, []);

  const clearTombstonesFor = useCallback((ids: string[]) => {
    const current = tombstonesRef.current;
    let changed = false;
    const next = { ...current };
    for (const id of ids) {
      if (id in next) {
        delete next[id];
        changed = true;
      }
    }
    if (!changed) return;
    tombstonesRef.current = next;
    saveTombstones(next);
    setTombstones(next);
  }, []);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    (async () => {
      try {
        const storedTombstones = loadTombstones();
        tombstonesRef.current = storedTombstones;
        setTombstones(storedTombstones);
        let all = await loadAllSets();
        if (!all.length) {
          const first = createEmptySet('我的复习');
          await saveSet(first);
          all = [first];
        }
        const stored = loadCurrentSetId();
        const activeSet = all.find((s) => s.id === stored) ?? all[0];
        const active = activeSet.id;
        setsRef.current = all;
        setSets(all);
        currentIdRef.current = active;
        setCurrentSetId(active);
        saveCurrentSetId(active);
        // Reopen an in-progress round only when the app was closed while actively reviewing.
        // Rounds explicitly exited by the user stay on the desk as "继续复习".
        if (activeSet.reviewSession && !activeSet.reviewSession.paused && !isSessionFinished(activeSet.reviewSession)) {
          setReviewOpen(true);
        }
      } catch (err) {
        console.error('Failed to open local database', err);
        const fallback = loadAllSetsFallback();
        setsRef.current = fallback;
        setSets(fallback);
        currentIdRef.current = fallback[0].id;
        setCurrentSetId(fallback[0].id);
        setToast({ id: 1, message: '浏览器本地存储不可用，本次数据可能无法保留。', tone: 'error' });
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Restore a saved Supabase session once on boot.
  useEffect(() => {
    if (!isCloudConfigured) {
      setAuthChecking(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const restored = await getSessionUser();
        if (!cancelled && restored) {
          initialSyncRef.current = true;
          userRef.current = restored;
          setUser(restored);
        }
      } catch (err) {
        console.warn('Failed to restore cloud session', err);
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const applySetUpdate = useCallback((id: string, updater: (set: StudySet) => StudySet, touch = true) => {
    const list = setsRef.current;
    const idx = list.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const prev = list[idx];
    let next = updater(prev);
    if (touch) next = { ...next, updatedAt: Math.max(Date.now(), prev.updatedAt + 1) };
    const newList = list.map((s, i) => (i === idx ? next : s));
    setsRef.current = newList;
    setSets(newList);
    clearTombstonesFor([id]);
    saveSet(next).catch((err) => {
      console.error('Failed to save set', err);
      showToast('保存到本地数据库失败，可能是浏览器存储空间不足。', 'error');
    });
  }, [clearTombstonesFor, showToast]);

  const updateActiveSet = useCallback(
    (updater: (set: StudySet) => StudySet) => applySetUpdate(currentIdRef.current, updater),
    [applySetUpdate]
  );

  const currentSet = useMemo(
    () => sets.find((s) => s.id === currentSetId) ?? sets[0] ?? null,
    [sets, currentSetId]
  );

  // If a question in the active round was deleted elsewhere, shrink the round to the
  // remaining questions instead of getting stuck on a missing card.
  useEffect(() => {
    const session = currentSet?.reviewSession;
    if (!session) return;
    const available = new Set(currentSet.questions.map((q) => q.id));
    const reconciled = reconcileReviewSession(session, available);
    if (reconciled === session) return;
    if (!reconciled.questionIds.length) {
      updateActiveSet((set) => ({ ...set, reviewSession: undefined }));
      setReviewOpen(false);
      return;
    }
    updateActiveSet((set) => (set.reviewSession ? { ...set, reviewSession: reconcileReviewSession(set.reviewSession, available) } : set));
  }, [currentSet, updateActiveSet]);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    window.scrollTo(0, 0);
  }, []);

  const selectSet = useCallback((id: string) => {
    if (!setsRef.current.some((s) => s.id === id)) return;
    currentIdRef.current = id;
    setCurrentSetId(id);
    saveCurrentSetId(id);
    setReviewOpen(false);
  }, []);

  const createSet = useCallback(
    (title: string) => {
      const fresh = createEmptySet(title.trim() || '新资料集');
      const list = [fresh, ...setsRef.current];
      setsRef.current = list;
      setSets(list);
      clearTombstonesFor([fresh.id]);
      saveSet(fresh).catch((err) => console.error(err));
      currentIdRef.current = fresh.id;
      setCurrentSetId(fresh.id);
      saveCurrentSetId(fresh.id);
      setRoute('library');
      showToast('已新建资料集，去导入资料吧。', 'success');
    },
    [clearTombstonesFor, showToast]
  );

  const renameSet = useCallback(
    (id: string, title: string) => applySetUpdate(id, (s) => ({ ...s, title })),
    [applySetUpdate]
  );

  const deleteSet = useCallback(
    (id: string) => {
      const deletedTitle = setsRef.current.find((s) => s.id === id)?.title || '未命名资料集';
      if (task?.setId === id) taskAbortRef.current?.abort();
      const remaining = setsRef.current.filter((s) => s.id !== id);
      let nextList = remaining;
      if (!nextList.length) {
        const fresh = createEmptySet('我的复习');
        nextList = [fresh];
        saveSet(fresh).catch((err) => console.error(err));
      }
      setsRef.current = nextList;
      setSets(nextList);
      markTombstones([id]);
      removeSet(id).catch((err) => console.error(err));
      if (currentIdRef.current === id) {
        const nextId = nextList[0].id;
        currentIdRef.current = nextId;
        setCurrentSetId(nextId);
        saveCurrentSetId(nextId);
        setReviewOpen(false);
        setEditorId(null);
        setExportOpen(false);
      }
      showToast(`已删除科目「${deletedTitle}」。`, 'info');
    },
    [markTombstones, showToast, task]
  );

  const requestDeleteSet = useCallback(
    (id: string) => {
      const list = setsRef.current;
      if (!list.some((s) => s.id === id)) return;
      if (list.length <= 1) {
        showToast('至少保留一个科目；可以先新建一摞卡片再删除。', 'info');
        return;
      }
      setDeleteSetId(id);
    },
    [showToast]
  );

  const changeSummaryMode = useCallback((mode: 'detailed' | 'brief') => {
    setSummaryMode(mode);
    saveSummaryMode(mode);
  }, []);

  const applyRemoteData = useCallback((data: CloudStudyData) => {
    const prevSets = setsRef.current;
    const prevIds = new Set(prevSets.map((s) => s.id));
    const nextSets = data.sets.length ? data.sets : [createEmptySet('我的复习')];
    const nextIds = new Set(nextSets.map((s) => s.id));
    for (const set of nextSets) saveSet(set).catch((err) => console.error('Failed to save synced set', err));
    for (const id of prevIds) {
      if (!nextIds.has(id)) removeSet(id).catch((err) => console.error('Failed to remove synced set', err));
    }
    skipSyncEffectRef.current = true;
    setsRef.current = nextSets;
    setSets(nextSets);
    tombstonesRef.current = data.tombstones;
    saveTombstones(data.tombstones);
    setTombstones(data.tombstones);
    if (!nextIds.has(currentIdRef.current)) {
      const nextId = nextSets[0].id;
      currentIdRef.current = nextId;
      setCurrentSetId(nextId);
      saveCurrentSetId(nextId);
      setReviewOpen(false);
      setEditorId(null);
      setExportOpen(false);
    }
  }, []);

  const applyRemoteSettings = useCallback((next: ApiSettings) => {
    const stored = saveApiSettings(next, next.updatedAt ?? Date.now());
    apiRef.current = stored;
    setApi(stored);
  }, []);

  const scheduleSync = useCallback((delay = 800) => {
    if (!userRef.current) return;
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void syncNowRef.current();
    }, delay);
  }, []);

  const syncAccountSettings = useCallback(async (userId: string) => {
    const cloudRow = await fetchCloudSettings(userId);
    const local = apiRef.current;
    const localStamp = local.updatedAt ?? 0;
    const localHasKey = Boolean(local.apiKey.trim());
    const cloudHasKey = Boolean(cloudRow?.settings.apiKey.trim());
    if (cloudRow && cloudHasKey) {
      if (!localHasKey || cloudRow.updatedAt > localStamp) {
        applyRemoteSettings(cloudRow.settings);
      } else if (localStamp > cloudRow.updatedAt) {
        await pushCloudSettings(userId, local);
      }
    } else if (localHasKey) {
      await pushCloudSettings(userId, local);
    }
  }, [applyRemoteSettings]);

  const syncNow = useCallback(async (): Promise<boolean> => {
    const currentUser = userRef.current;
    if (!currentUser || !isCloudConfigured) return false;
    if (syncingRef.current) {
      syncQueuedRef.current = true;
      return false;
    }
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setSyncStatus('error');
      setSyncError('当前没有网络连接，连上网络后会自动重试。');
      return false;
    }

    syncingRef.current = true;
    syncQueuedRef.current = false;
    setSyncStatus('syncing');
    setSyncError(null);
    let ok = false;

    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const cloudRow = await fetchCloudState(currentUser.id);
        if (userRef.current?.id !== currentUser.id) return false;
        const cloud = cloudRow ? cloudRow.data : emptyCloudData();
        const localBefore: CloudStudyData = { sets: setsRef.current, tombstones: tombstonesRef.current };
        let localForMerge = localBefore;

        if (initialSyncRef.current) {
          initialSyncRef.current = false;
          // A fresh device starts with an empty "我的复习". Don't upload that placeholder
          // when the account already has real data in the cloud.
          if (cloud.sets.length > 0) {
            const filtered = localBefore.sets.filter((s) => !(s.title === '我的复习' && isEmptyStudySet(s)));
            if (filtered.length !== localBefore.sets.length) localForMerge = { ...localBefore, sets: filtered };
          }
        }

        const merged = mergeCloudData(localForMerge, cloud);
        if (!cloudDataEqual(localBefore, merged)) applyRemoteData(merged);

        const needsPush = !cloudRow || !cloudDataEqual(merged, cloud);
        if (needsPush) {
          const saved = await pushCloudState(currentUser.id, merged, cloudRow ? cloudRow.revision : null);
          if (userRef.current?.id !== currentUser.id) return false;
          if (!saved) continue; // revision conflict: pull again and merge
        }

        await syncAccountSettings(currentUser.id);
        if (userRef.current?.id !== currentUser.id) return false;
        ok = true;
        break;
      }

      if (ok) {
        setLastSyncedAt(Date.now());
        setSyncStatus('synced');
        setSyncError(null);
      } else {
        setSyncStatus('error');
        setSyncError('云端数据刚在其他设备上更新，请稍后重试。');
      }
    } catch (err) {
      if (userRef.current?.id === currentUser.id) {
        console.error('Cloud sync failed', err);
        setSyncStatus('error');
        setSyncError(describeCloudError(err));
      }
      ok = false;
    } finally {
      syncingRef.current = false;
      if (syncQueuedRef.current) {
        syncQueuedRef.current = false;
        scheduleSync(250);
      }
    }
    return ok;
  }, [applyRemoteData, scheduleSync, syncAccountSettings]);

  useEffect(() => {
    syncNowRef.current = syncNow;
  }, [syncNow]);

  // First sync after restoring a session or finishing login/registration.
  useEffect(() => {
    if (loading || authChecking) return;
    if (!user || bootSyncDoneRef.current) return;
    bootSyncDoneRef.current = true;
    initialSyncRef.current = true;
    void syncNowRef.current();
  }, [loading, authChecking, user]);

  // Debounced push after local study data changes while logged in.
  useEffect(() => {
    if (!userRef.current) return;
    if (skipSyncEffectRef.current) {
      skipSyncEffectRef.current = false;
      return;
    }
    scheduleSync(900);
  }, [sets, tombstones, scheduleSync]);

  // Pull remote changes when returning to the tab, reconnecting, or every 20 seconds.
  useEffect(() => {
    if (!user) return;
    const pull = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void syncNowRef.current();
    };
    // When leaving the tab/app, flush pending local edits immediately instead of waiting for the debounce.
    const flushOnHide = () => {
      if (document.visibilityState === 'hidden' && navigator.onLine !== false) void syncNowRef.current();
    };
    const timer = window.setInterval(pull, 20000);
    window.addEventListener('focus', pull);
    window.addEventListener('online', pull);
    document.addEventListener('visibilitychange', pull);
    document.addEventListener('visibilitychange', flushOnHide);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', pull);
      window.removeEventListener('online', pull);
      document.removeEventListener('visibilitychange', pull);
      document.removeEventListener('visibilitychange', flushOnHide);
    };
  }, [user]);

  // On a fresh device with no local study content, invite the user to sign in once.
  useEffect(() => {
    if (loading || authChecking || autoAuthCheckedRef.current) return;
    autoAuthCheckedRef.current = true;
    if (!isCloudConfigured || userRef.current) return;
    if (loadAuthPromptDismissed()) return;
    if (setsRef.current.some((s) => !isEmptyStudySet(s))) return;
    setAuthMode('login');
    setAuthOpen(true);
  }, [loading, authChecking]);

  const saveSettings = useCallback((next: ApiSettings) => {
    const stamp = Math.max(Date.now(), (apiRef.current.updatedAt ?? 0) + 1);
    const stored = saveApiSettings(next, stamp);
    apiRef.current = stored;
    setApi(stored);
    if (userRef.current) scheduleSync(80);
  }, [scheduleSync]);

  const importSets = useCallback((incoming: StudySet[]) => {
    const list = [...setsRef.current];
    for (const s of incoming) {
      const idx = list.findIndex((x) => x.id === s.id);
      if (idx >= 0) list[idx] = s;
      else list.push(s);
      saveSet(s).catch((err) => console.error(err));
    }
    setsRef.current = list;
    setSets(list);
    clearTombstonesFor(incoming.map((s) => s.id));
  }, [clearTombstonesFor]);

  const clearAll = useCallback(() => {
    taskAbortRef.current?.abort();
    const removedIds = setsRef.current.map((s) => s.id);
    for (const s of setsRef.current) removeSet(s.id).catch((err) => console.error(err));
    const fresh = createEmptySet('我的复习');
    setsRef.current = [fresh];
    setSets([fresh]);
    markTombstones(removedIds);
    saveSet(fresh).catch((err) => console.error(err));
    currentIdRef.current = fresh.id;
    setCurrentSetId(fresh.id);
    saveCurrentSetId(fresh.id);
    setReviewOpen(false);
    setEditorId(null);
    setExportOpen(false);
    setSetSheetOpen(false);
    setRoute('home');
    showToast('已清空全部学习数据。', 'info');
  }, [markTombstones, showToast]);

  const handleOpenAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
  }, []);

  const handleCloseAuth = useCallback(() => {
    setAuthOpen(false);
    saveAuthPromptDismissed();
  }, []);

  const handleAuthed = useCallback(
    (authed: AuthUser, mode: 'login' | 'register') => {
      saveAuthPromptDismissed();
      setAuthOpen(false);
      setSyncError(null);
      setSyncStatus('idle');
      setLastSyncedAt(null);
      initialSyncRef.current = true;
      bootSyncDoneRef.current = false;
      setAuthUser(authed);
      showToast(
        mode === 'register' ? `注册成功：${authed.username}，已自动登录。` : `已登录：${authed.username}，正在同步学习记录。`,
        'success'
      );
    },
    [setAuthUser, showToast]
  );

  const handleSignOut = useCallback(async () => {
    const currentUser = userRef.current;
    if (!currentUser) return;

    // Let an in-flight sync finish, then make a best-effort final sync before
    // clearing this device. If offline, logout still works via a local session clear.
    for (let i = 0; i < 40 && syncingRef.current; i += 1) {
      await new Promise((resolve) => window.setTimeout(resolve, 150));
    }
    const synced = await syncNowRef.current();

    try {
      await signOutCloud();
    } catch (err) {
      showToast(`退出登录失败：${describeCloudError(err, '请检查网络后重试。')}`, 'error');
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    syncQueuedRef.current = false;
    taskAbortRef.current?.abort();
    initialSyncRef.current = false;
    bootSyncDoneRef.current = false;
    skipSyncEffectRef.current = false;
    setAuthUser(null);

    for (const s of setsRef.current) removeSet(s.id).catch((err) => console.error(err));
    const fresh = createEmptySet('我的复习');
    setsRef.current = [fresh];
    setSets([fresh]);
    saveSet(fresh).catch((err) => console.error(err));
    tombstonesRef.current = {};
    saveTombstones({});
    setTombstones({});
    currentIdRef.current = fresh.id;
    setCurrentSetId(fresh.id);
    saveCurrentSetId(fresh.id);

    clearApiSettingsLocal();
    const defaults: ApiSettings = { ...DEFAULT_API_SETTINGS };
    apiRef.current = defaults;
    setApi(defaults);

    setSyncStatus('idle');
    setSyncError(null);
    setLastSyncedAt(null);
    setReviewOpen(false);
    setEditorId(null);
    setExportOpen(false);
    setSetSheetOpen(false);
    setAuthOpen(false);
    setRoute('home');
    saveAuthPromptDismissed();
    showToast(synced ? '已退出登录，本机缓存已清除。' : '已退出登录；有修改未能同步到云端。', synced ? 'info' : 'error');
  }, [setAuthUser, showToast]);

  const runTask = useCallback(
    async (setId: string, spec: TaskSpec) => {
      if (runningRef.current) {
        showToast('已有 AI 任务正在进行，请等它完成或先取消。', 'info');
        return;
      }
      runningRef.current = true;
      const controller = new AbortController();
      taskAbortRef.current = controller;
      setTask({ kind: spec.kind, label: spec.label, detail: '正在准备…', progress: null, setId });
      try {
        const result = await spec.run(controller.signal, (p) => {
          setTask((prev) => (prev ? { ...prev, progress: p.progress, detail: p.detail } : prev));
        });
        applySetUpdate(setId, result.apply);
        const warnings = result.warnings ?? [];
        const suffix = warnings.length ? `（有 ${warnings.length} 个部分未完成：${warnings[0]}）` : '';
        showToast(result.message + suffix, warnings.length ? 'info' : 'success');
      } catch (err) {
        if (isAbortError(err)) showToast('已取消当前任务。', 'info');
        else showToast(err instanceof Error ? err.message : '任务失败，请重试。', 'error');
      } finally {
        runningRef.current = false;
        if (taskAbortRef.current === controller) taskAbortRef.current = null;
        setTask(null);
      }
    },
    [applySetUpdate, showToast]
  );

  const cancelTask = useCallback(() => {
    taskAbortRef.current?.abort();
    setTask((prev) => (prev ? { ...prev, detail: '正在取消…' } : prev));
  }, []);

  const handleParse = useCallback(() => {
    if (!currentSet) return;
    if (!api.apiKey.trim() || !api.baseUrl.trim() || !api.model.trim()) {
      showToast('请先在「设置」中填写完整的 API 配置。', 'info');
      return;
    }
    if (!currentSet.sources.length) {
      showToast('请先导入资料。', 'info');
      return;
    }
    const docs = currentSet.sources;
    const existing = currentSet.questions;
    void runTask(currentSet.id, {
      kind: 'parse',
      label: 'AI 解析原题与知识点',
      run: async (signal, onProgress) => {
        const res: QuestionsTaskResult = await analyzeQuestionBank(api, docs, signal, onProgress);
        const seen = new Set(existing.map((q) => stemKey(q.stem)));
        const newCount = res.questions.filter((q) => !seen.has(stemKey(q.stem))).length;
        const skipped = res.questions.length - newCount;
        return {
          apply: (set) => {
            const fresh = dedupeQuestions(set.questions, res.questions);
            return { ...set, questions: [...set.questions, ...fresh] };
          },
          message:
            newCount > 0
              ? `解析完成：新增 ${newCount} 道原题和解析${skipped > 0 ? `，跳过 ${skipped} 道重复题` : ''}。`
              : `解析到 ${res.questions.length} 道题，但它们都已经在资料集中，没有新增。`,
          warnings: res.warnings
        };
      }
    });
  }, [api, currentSet, runTask, showToast]);

  const handleGenerate = useCallback(
    (options: GenerationOptions) => {
      if (!currentSet) return;
      if (!api.apiKey.trim() || !api.baseUrl.trim() || !api.model.trim()) {
        showToast('请先在「设置」中填写完整的 API 配置。', 'info');
        return;
      }
      if (!currentSet.sources.length) {
        showToast('请先导入讲义或粘贴文字。', 'info');
        return;
      }
      const docs = currentSet.sources;
      const existing = currentSet.questions;
      void runTask(currentSet.id, {
        kind: 'generate',
        label: 'AI 按讲义出题',
        run: async (signal, onProgress) => {
          const res = await generateQuestions(api, docs, options, signal, onProgress);
          const seen = new Set(existing.map((q) => stemKey(q.stem)));
          const newCount = res.questions.filter((q) => !seen.has(stemKey(q.stem))).length;
          const skipped = res.questions.length - newCount;
          const requested = options.mcq + options.judge + options.fill + options.short;
          return {
            apply: (set) => {
              const fresh = dedupeQuestions(set.questions, res.questions);
              return { ...set, questions: [...set.questions, ...fresh] };
            },
            message:
              newCount > 0
                ? `出题完成：新增 ${newCount} 道题（请求 ${requested} 道${skipped > 0 ? `，跳过 ${skipped} 道重复题` : ''}）。`
                : `生成了 ${res.questions.length} 道题，但都与已有题目重复，没有新增。可以换一批资料或调整题量后重试。`,
            warnings: res.warnings
          };
        }
      });
    },
    [api, currentSet, runTask, showToast]
  );

  const handleNotes = useCallback(() => {
    if (!currentSet) return;
    if (!api.apiKey.trim() || !api.baseUrl.trim() || !api.model.trim()) {
      showToast('请先在「设置」中填写完整的 API 配置。', 'info');
      return;
    }
    if (!currentSet.sources.length) {
      showToast('请先导入讲义或粘贴文字。', 'info');
      return;
    }
    const docs = currentSet.sources;
    void runTask(currentSet.id, {
      kind: 'notes',
      label: 'AI 总结知识点手册',
      run: async (signal, onProgress) => {
        const res = await generateKnowledgeNotes(api, docs, signal, onProgress);
        return {
          apply: (set) => ({ ...set, notes: res.notes }),
          message: `知识点手册已更新：共整理 ${res.notes.length} 个知识点。`,
          warnings: res.warnings
        };
      }
    });
  }, [api, currentSet, runTask, showToast]);

  const startReviewWithIds = useCallback(
    (ids: string[], title: string, source: ReviewSource = 'custom') => {
      const available = new Set((currentSet?.questions ?? []).map((q) => q.id));
      const validIds = ids.filter((id) => available.has(id));
      if (!validIds.length) {
        showToast('还没有可复习的题目。', 'info');
        return;
      }
      const session = createReviewSession({ title, source, questionIds: validIds });
      updateActiveSet((set) => ({ ...set, reviewSession: session }));
      setReviewOpen(true);
    },
    [currentSet, showToast, updateActiveSet]
  );

  const startReview = useCallback(
    (filter: DeckFilter) => {
      const questions = currentSet?.questions ?? [];
      if (!questions.length) {
        showToast('还没有题目，先导入资料并生成题目。', 'info');
        setRoute('library');
        return;
      }
      let pool = filter === 'due' ? buildDeck(questions, 'due') : filter === 'wrong' ? buildDeck(questions, 'wrong') : buildDeck(questions, 'all');
      if (filter === 'due' && !pool.length) pool = buildDeck(questions, 'all');
      if (filter === 'wrong' && !pool.length) {
        showToast('暂时没有错题。', 'info');
        return;
      }
      const label = filter === 'wrong' ? '错题重练' : filter === 'due' ? '待巩固' : '全部题目';
      startReviewWithIds(pool.map((q) => q.id), `${label} · ${pool.length} 题`, filter);
    },
    [currentSet, showToast, startReviewWithIds]
  );

  const resumeSession = useMemo(() => getResumableReviewSession(currentSet), [currentSet]);
  const reviewSession = currentSet?.reviewSession ?? null;
  const reviewQuestions = useMemo<Question[]>(() => {
    if (!reviewSession || !currentSet) return [];
    const map = new Map(currentSet.questions.map((q) => [q.id, q]));
    return reviewSession.questionIds.map((id) => map.get(id)).filter((q): q is Question => Boolean(q));
  }, [reviewSession, currentSet]);

  const handleContinueReview = useCallback(() => {
    if (!resumeSession) {
      showToast('没有进行中的复习。', 'info');
      return;
    }
    updateActiveSet((set) => (set.reviewSession ? { ...set, reviewSession: { ...set.reviewSession, paused: false } } : set));
    setReviewOpen(true);
  }, [resumeSession, showToast, updateActiveSet]);

  const handleReviewRate = useCallback(
    (questionId: string, rating: Mastery, objectiveCorrect: boolean | null) => {
      updateActiveSet((set) => {
        const session = set.reviewSession;
        if (!session || isSessionFinished(session)) return set;
        const nextSession = recordSessionResult(session, questionId, rating, objectiveCorrect);
        if (nextSession === session) return set;
        return {
          ...set,
          questions: set.questions.map((q) => (q.id === questionId ? applyRating(q, rating, objectiveCorrect) : q)),
          reviewSession: nextSession
        };
      });
    },
    [updateActiveSet]
  );

  const handleRetryUnfamiliar = useCallback(
    (ids: string[]) => {
      startReviewWithIds(ids, `本轮未掌握 · ${ids.length} 题`, 'retry');
    },
    [startReviewWithIds]
  );

  const closeReview = useCallback(() => {
    setReviewOpen(false);
    const session = setsRef.current.find((s) => s.id === currentIdRef.current)?.reviewSession;
    if (!session) return;
    if (isSessionFinished(session)) {
      updateActiveSet((set) => ({ ...set, reviewSession: undefined }));
      return;
    }
    updateActiveSet((set) => (set.reviewSession ? { ...set, reviewSession: pauseReviewSession(set.reviewSession) } : set));
    showToast(`已保留复习进度，下次可从第 ${Math.min(session.index + 1, session.questionIds.length)} 题继续。`, 'info');
  }, [showToast, updateActiveSet]);

  const saveQuestion = useCallback(
    (updated: Question) => {
      updateActiveSet((set) => ({
        ...set,
        questions: set.questions.map((q) => (q.id === updated.id ? updated : q))
      }));
      setEditorId(null);
      showToast('题目已更新。', 'success');
    },
    [showToast, updateActiveSet]
  );

  const deleteQuestion = useCallback(
    (id: string) => {
      updateActiveSet((set) => ({ ...set, questions: set.questions.filter((q) => q.id !== id) }));
      setEditorId(null);
      showToast('已删除这道题。', 'info');
    },
    [showToast, updateActiveSet]
  );

  const openExport = useCallback(() => {
    if (!currentSet) return;
    if (!currentSet.questions.length && !currentSet.notes.length) {
      showToast('还没有可导出的题目或知识点。', 'info');
      return;
    }
    setExportOpen(true);
  }, [currentSet, showToast]);

  if (loading || authChecking) {
    return (
      <div className="boot-screen">
        <span className="boot-mark">拾</span>
        <LoaderCircle size={20} className="spin" />
        <p>正在铺开桌面…</p>
      </div>
    );
  }

  if (!currentSet) {
    return (
      <div className="boot-screen">
        <span className="boot-mark">拾</span>
        <p>没有可用的资料集。</p>
        <button type="button" className="btn btn-primary" onClick={clearAll}>重新开始</button>
      </div>
    );
  }

  const apiReady = Boolean(api.apiKey.trim() && api.baseUrl.trim() && api.model.trim());
  const editorQuestion = editorId ? currentSet.questions.find((q) => q.id === editorId) ?? null : null;

  const currentIndex = Math.max(1, sets.findIndex((s) => s.id === currentSet.id) + 1);
  const deleteSetTarget = deleteSetId ? sets.find((s) => s.id === deleteSetId) ?? null : null;
  const handleSelectDelta = (delta: number) => {
    if (sets.length < 2) {
      showToast('长桌上只有这一科，点刻度尺的「＋」可以再放一摞卡片。', 'info');
      return;
    }
    const at = sets.findIndex((s) => s.id === currentSet.id);
    const next = (at + delta + sets.length) % sets.length;
    selectSet(sets[next].id);
    showToast(`已移到 ${String(next + 1).padStart(2, '0')} · ${sets[next].title || '未命名资料集'}`, 'info');
  };

  return (
    <div className="desk-shell">
      <DeskRuler
        sets={sets}
        currentId={currentSet.id}
        onSelect={(id) => {
          selectSet(id);
          navigate('home');
        }}
        onManage={() => setSetSheetOpen(true)}
        onOpenOverview={() => setOverviewOpen(true)}
        onRequestDelete={(set) => requestDeleteSet(set.id)}
      />

      <main className="desk-content">
        {route === 'home' ? (
          <TodayDesk
            set={currentSet}
            index={currentIndex}
            apiReady={apiReady}
            cloudConfigured={isCloudConfigured}
            user={user}
            resumeSession={resumeSession}
            focusTimer={focusTimer}
            onOpenAuth={handleOpenAuth}
            onOpenSettings={() => navigate('settings')}
            onOpenLibrary={() => navigate('library')}
            onOpenKnowledge={() => navigate('knowledge')}
            onOpenBank={() => navigate('bank')}
            onStartReview={startReview}
            onContinueReview={handleContinueReview}
            onOpenSetSheet={() => setSetSheetOpen(true)}
            onOpenExport={openExport}
            onSelectDelta={handleSelectDelta}
            onOpenOverview={() => setOverviewOpen(true)}
            onRequestDelete={() => requestDeleteSet(currentSet.id)}
          />
        ) : (
          <div className="page-wrap desk-layer">
            {route === 'bank' ? (
              <QuestionBankPage
                set={currentSet}
                onStartReview={(ids, title) => startReviewWithIds(ids, title, 'custom')}
                onOpenLibrary={() => navigate('library')}
              />
            ) : null}
            {route === 'library' ? (
              <LibraryPage
                set={currentSet}
                apiReady={apiReady}
                aiLabel={api.model.trim() ? `${PROVIDER_PRESETS[api.provider].label} · ${api.model.trim()}` : `${PROVIDER_PRESETS[api.provider].label} · 未设置模型`}
                busy={Boolean(task)}
                onUpdateSet={updateActiveSet}
                onParse={handleParse}
                onGenerate={handleGenerate}
                onGoSettings={() => navigate('settings')}
                onToast={showToast}
              />
            ) : null}
            {route === 'knowledge' ? (
              <KnowledgePage
                set={currentSet}
                apiReady={apiReady}
                busy={Boolean(task)}
                summaryMode={summaryMode}
                onChangeSummaryMode={changeSummaryMode}
                onGenerateNotes={handleNotes}
                onGoSettings={() => navigate('settings')}
                onEditQuestion={setEditorId}
                onPracticeIds={(ids, title) => startReviewWithIds(ids, `${title} · ${ids.length} 题`, 'knowledge')}
                onOpenLibrary={() => navigate('library')}
              />
            ) : null}
            {route === 'settings' ? (
              <SettingsPage
                settings={api}
                sets={sets}
                cloudConfigured={isCloudConfigured}
                user={user}
                syncStatus={syncStatus}
                syncError={syncError}
                lastSyncedAt={lastSyncedAt}
                onOpenAuth={handleOpenAuth}
                onSyncNow={() => void syncNowRef.current()}
                onSignOut={handleSignOut}
                onSave={saveSettings}
                onImportSets={importSets}
                onClearAll={clearAll}
                onToast={showToast}
              />
            ) : null}
          </div>
        )}
      </main>

      <DeskLayerTabs route={route} onNavigate={navigate} onOpenSettings={() => navigate('settings')} />
      <TaskPill task={task} onCancel={cancelTask} />
      <Toast toast={toast} onDismiss={dismissToast} />
      <FocusOverlay timer={focusTimer} subjectTitle={currentSet.title} />

      {overviewOpen ? (
        <DeskOverview
          sets={sets}
          currentId={currentSet.id}
          onSelect={(id) => {
            selectSet(id);
            setOverviewOpen(false);
            navigate('home');
          }}
          onOpenLayer={(next) => {
            setOverviewOpen(false);
            navigate(next);
          }}
          onManage={() => {
            setOverviewOpen(false);
            setSetSheetOpen(true);
          }}
          onRequestDelete={(set) => requestDeleteSet(set.id)}
          onClose={() => setOverviewOpen(false)}
        />
      ) : null}

      {reviewOpen && reviewSession ? (
        <Review
          key={reviewSession.id}
          session={reviewSession}
          questions={reviewQuestions}
          summaryMode={summaryMode}
          onChangeSummaryMode={changeSummaryMode}
          onRate={handleReviewRate}
          onClose={closeReview}
          onRetry={handleRetryUnfamiliar}
        />
      ) : null}

      {setSheetOpen ? (
        <SetSheet
          sets={sets}
          currentId={currentSet.id}
          onSelect={selectSet}
          onNew={createSet}
          onRename={renameSet}
          onDelete={deleteSet}
          onToast={showToast}
          onClose={() => setSetSheetOpen(false)}
        />
      ) : null}

      {deleteSetTarget ? (
        <DeleteSetSheet
          set={deleteSetTarget}
          isCurrent={deleteSetTarget.id === currentSet.id}
          onCancel={() => setDeleteSetId(null)}
          onConfirm={() => {
            const id = deleteSetTarget.id;
            setDeleteSetId(null);
            deleteSet(id);
          }}
        />
      ) : null}

      {exportOpen ? <ExportModal set={currentSet} onClose={() => setExportOpen(false)} onToast={showToast} /> : null}

      {editorQuestion ? (
        <QuestionEditor
          question={editorQuestion}
          onSave={saveQuestion}
          onDelete={deleteQuestion}
          onClose={() => setEditorId(null)}
        />
      ) : null}

      {authOpen ? (
        <AuthSheet
          key={authMode}
          initialMode={authMode}
          onClose={handleCloseAuth}
          onAuthed={handleAuthed}
        />
      ) : null}
    </div>
  );
}

function loadAllSetsFallback(): StudySet[] {
  const fresh = createEmptySet('我的复习');
  return [fresh];
}
