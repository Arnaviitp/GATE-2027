import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calculator as CalcIcon,
  Clock,
  Cloud,
  CloudOff,
  Flame,
  HelpCircle,
  LayoutGrid,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import chaptersData from './data/chapters.json';
import questionsData from './data/questions.json';
import type {
  AppView,
  AttemptRecord,
  Chapter,
  GlobalStats,
  Question,
  QuizMode,
  QuizSession,
  RevisionFilter,
  SyncState,
  UserAnswer,
  UserPreferences,
} from './types';
import {
  checkAnswer,
  formatMarksValue,
  getQuestionEarnedMarks,
  isAnswerProvided,
} from './utils/grading';
import {
  playCorrectSound,
  playGiftUnwrapSound,
  playIncorrectSound,
  playStreakFanfare,
} from './utils/sound';
import { SnowfallOverlay, triggerFestiveBurst } from './components/SnowfallOverlay';
import { FestiveCornerScene } from './components/FestiveCornerScene';
import {
  getOrCreateUserId,
  isLegacyMigrationDone,
  loadGlobalStats,
  loadLocalAttempts,
  loadPendingSyncIds,
  loadPreferences,
  loadSession,
  markLegacyMigrationDone,
  saveGlobalStats,
  saveLocalAttempts,
  savePendingSyncIds,
  savePreferences,
  saveSession,
} from './utils/storage';
import {
  attemptToSession,
  fetchGlobalStatsFromServer,
  fetchServerAttempts,
  flushAttemptKeepalive,
  mergeAttemptRecords,
  pushAttemptToServer,
  recoverLegacyAttempts,
  sessionToAttempt,
  syncAttemptsBatch,
  syncGlobalStatsToServer,
} from './utils/attemptSync';
import { Header } from './components/Header';
import { ChapterSelect } from './components/ChapterSelect';
import { QuestionCard } from './components/QuestionCard';
import { SolutionPanel } from './components/SolutionPanel';
import { QuestionPalette } from './components/QuestionPalette';
import { ResultsScreen } from './components/ResultsScreen';
import { Calculator } from './components/Calculator';
import { MyAttemptsPage } from './components/MyAttemptsPage';
import { AttemptReviewPage } from './components/AttemptReviewPage';

const ALL_CHAPTERS = chaptersData as unknown as Chapter[];
const ALL_QUESTIONS = questionsData as unknown as Question[];
const NAV_STATE_KEY = 'gate_cse_2027_nav_v1';

function formatClock(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function loadSavedNav(): { view?: AppView; reviewAttemptId?: string | null } {
  try {
    const raw = localStorage.getItem(NAV_STATE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveNavState(view: AppView, reviewAttemptId: string | null): void {
  try {
    localStorage.setItem(NAV_STATE_KEY, JSON.stringify({ view, reviewAttemptId }));
  } catch {
    // ignore
  }
}

export const App: React.FC = () => {
  const userId = useMemo(() => getOrCreateUserId(), []);

  const questionMap = useMemo(() => {
    const map: Record<string, Question> = {};
    for (const q of ALL_QUESTIONS) map[q.id] = q;
    return map;
  }, []);

  const chapterMap = useMemo(() => {
    const map: Record<string, Chapter> = {};
    for (const c of ALL_CHAPTERS) map[c.id] = c;
    return map;
  }, []);

  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [stats, setStats] = useState<GlobalStats>(() => loadGlobalStats());

  const initialBootstrap = useMemo(() => {
    const savedSession = loadSession();
    const initialStats = loadGlobalStats();
    const localAttempts = loadLocalAttempts();
    const pending = loadPendingSyncIds();
    const legacyDone = isLegacyMigrationDone();
    const { attempts: recoveredMap, recoveredIds } = recoverLegacyAttempts({
      existingAttempts: localAttempts,
      session: savedSession,
      stats: initialStats,
      chapters: ALL_CHAPTERS,
      questions: ALL_QUESTIONS,
      questionMap,
      chapterMap,
      userId,
      legacyAlreadyMigrated: legacyDone,
    });

    if (recoveredIds.length > 0) {
      saveLocalAttempts(recoveredMap);
    }
    if (!legacyDone && (recoveredIds.length > 0 || Object.keys(initialStats.attempts).length > 0)) {
      markLegacyMigrationDone();
    }

    const mergedPending = Array.from(new Set([...pending, ...recoveredIds]));
    if (mergedPending.length !== pending.length) {
      savePendingSyncIds(mergedPending);
    }

    const nav = loadSavedNav();
    let initialView: AppView = savedSession ? savedSession.view : 'home';
    let initialReviewId: string | null = null;
    if (nav.view === 'attempts') {
      initialView = 'attempts';
    } else if (
      nav.view === 'attempt_review' &&
      nav.reviewAttemptId &&
      recoveredMap[nav.reviewAttemptId]
    ) {
      initialView = 'attempt_review';
      initialReviewId = nav.reviewAttemptId;
    }

    return {
      savedSession,
      attemptsMap: recoveredMap,
      pendingIds: mergedPending,
      initialView,
      initialReviewId,
    };
  }, [questionMap, chapterMap, userId]);

  const [session, setSession] = useState<QuizSession | null>(() => initialBootstrap.savedSession);
  const [attemptsMap, setAttemptsMap] = useState<Record<string, AttemptRecord>>(
    () => initialBootstrap.attemptsMap
  );
  const [pendingSyncIds, setPendingSyncIds] = useState<string[]>(() => initialBootstrap.pendingIds);
  const [activeView, setActiveView] = useState<AppView>(() => initialBootstrap.initialView);
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(
    () => initialBootstrap.initialReviewId
  );

  const [syncState, setSyncState] = useState<SyncState>(() => ({
    status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'synced',
    pendingCount: initialBootstrap.pendingIds.length,
    lastSyncedAt: null,
    lastError: null,
  }));

  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [streak, setStreak] = useState(0);

  // Refs for reliable async / unload / retry access
  const attemptsMapRef = useRef(attemptsMap);
  attemptsMapRef.current = attemptsMap;
  const pendingIdsRef = useRef(pendingSyncIds);
  pendingIdsRef.current = pendingSyncIds;
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const retryAttemptCountRef = useRef(0);
  const debounceTimerRef = useRef<number | null>(null);

  // Sync theme & font size to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    document.documentElement.setAttribute('data-font', prefs.fontSize);
    savePreferences(prefs);
  }, [prefs]);

  // Persist nav view for attempts/attempt_review refresh recovery
  useEffect(() => {
    if (activeView === 'attempts' || activeView === 'attempt_review') {
      saveNavState(activeView, reviewAttemptId);
    } else {
      saveNavState(activeView, null);
    }
  }, [activeView, reviewAttemptId]);

  // Persist stats locally + push to server
  const statsSyncTimerRef = useRef<number | null>(null);
  useEffect(() => {
    saveGlobalStats(stats);
    if (statsSyncTimerRef.current) window.clearTimeout(statsSyncTimerRef.current);
    statsSyncTimerRef.current = window.setTimeout(() => {
      void syncGlobalStatsToServer(userId, stats);
    }, 400);
    return () => {
      if (statsSyncTimerRef.current) window.clearTimeout(statsSyncTimerRef.current);
    };
  }, [stats, userId]);

  // Persist attemptsMap & pendingSyncIds to localStorage whenever they change
  useEffect(() => {
    saveLocalAttempts(attemptsMap);
  }, [attemptsMap]);

  useEffect(() => {
    savePendingSyncIds(pendingSyncIds);
    setSyncState((prev) => ({
      ...prev,
      pendingCount: pendingSyncIds.length,
      status:
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'offline'
          : pendingSyncIds.length > 0 && prev.status === 'synced'
          ? 'pending_retry'
          : prev.status,
    }));
  }, [pendingSyncIds]);

  const markAttemptPending = useCallback((attemptId: string) => {
    setPendingSyncIds((prev) => (prev.includes(attemptId) ? prev : [...prev, attemptId]));
  }, []);

  const syncSingleAttemptNow = useCallback(async (attempt: AttemptRecord) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState((prev) => ({
        ...prev,
        status: 'offline',
        lastError: 'Browser is offline',
      }));
      return false;
    }

    setSyncState((prev) => ({ ...prev, status: 'syncing', lastError: null }));
    const res = await pushAttemptToServer(attempt);
    if (res.ok && res.attempt) {
      const serverAtt = res.attempt;
      setAttemptsMap((prev) => {
        const cur = prev[serverAtt.id];
        if (!cur) return { ...prev, [serverAtt.id]: serverAtt };
        return { ...prev, [serverAtt.id]: mergeAttemptRecords(cur, serverAtt, questionMap) };
      });
      setPendingSyncIds((prev) => prev.filter((id) => id !== attempt.id));
      retryAttemptCountRef.current = 0;
      setSyncState((prev) => ({
        status: prev.pendingCount <= 1 ? 'synced' : 'pending_retry',
        pendingCount: Math.max(0, prev.pendingCount - 1),
        lastSyncedAt: Date.now(),
        lastError: null,
      }));
      return true;
    }

    setSyncState((prev) => ({
      ...prev,
      status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'pending_retry',
      lastError: 'Server sync failed — retrying automatically',
    }));
    return false;
  }, [questionMap]);

  const flushPendingQueue = useCallback(async () => {
    const ids = pendingIdsRef.current;
    if (ids.length === 0) return true;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState((prev) => ({ ...prev, status: 'offline' }));
      return false;
    }

    const batch = ids.map((id) => attemptsMapRef.current[id]).filter(Boolean);
    if (batch.length === 0) {
      setPendingSyncIds([]);
      return true;
    }

    setSyncState((prev) => ({ ...prev, status: 'syncing', lastError: null }));
    const res = await syncAttemptsBatch(batch, userId);
    if (res.ok && res.attempts) {
      setAttemptsMap((prev) => {
        const next = { ...prev };
        for (const srv of res.attempts!) {
          next[srv.id] = next[srv.id]
            ? mergeAttemptRecords(next[srv.id], srv, questionMap)
            : srv;
        }
        return next;
      });
      setPendingSyncIds((prev) => prev.filter((id) => !ids.includes(id)));
      retryAttemptCountRef.current = 0;
      setSyncState({
        status: 'synced',
        pendingCount: 0,
        lastSyncedAt: Date.now(),
        lastError: null,
      });
      return true;
    }

    setSyncState((prev) => ({
      ...prev,
      status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'pending_retry',
      lastError: 'Temporary sync error — retrying automatically',
    }));
    return false;
  }, [userId, questionMap]);

  // Startup server hydration & merge (never loses local or server attempts)
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      const [remoteAttempts, remoteStats] = await Promise.all([
        fetchServerAttempts(userId),
        fetchGlobalStatsFromServer(userId),
      ]);
      if (cancelled) return;

      if (remoteStats) {
        setStats((prev) => {
          const mergedAttempts = { ...remoteStats.attempts };
          for (const [qid, localStat] of Object.entries(prev.attempts)) {
            const rem = mergedAttempts[qid];
            if (!rem || (localStat.updatedAt || 0) >= (rem.updatedAt || 0)) {
              mergedAttempts[qid] = localStat;
            }
          }
          const mergedBookmarks = Array.from(
            new Set([...remoteStats.bookmarks, ...prev.bookmarks])
          );
          return { attempts: mergedAttempts, bookmarks: mergedBookmarks };
        });
      }

      if (remoteAttempts) {
        const next: Record<string, AttemptRecord> = { ...attemptsMapRef.current };
        const remoteById = new Map(remoteAttempts.map((r) => [r.id, r]));
        const toUpload: AttemptRecord[] = [];

        for (const rem of remoteAttempts) {
          const loc = next[rem.id];
          next[rem.id] = loc ? mergeAttemptRecords(loc, rem, questionMap) : rem;
        }

        for (const [id, loc] of Object.entries(next)) {
          const rem = remoteById.get(id);
          if (!rem || loc.updatedAt > rem.updatedAt || loc.version > rem.version) {
            toUpload.push(loc);
          }
        }

        setAttemptsMap(next);

        if (toUpload.length > 0) {
          const uploadedIds = new Set(toUpload.map((a) => a.id));
          const syncRes = await syncAttemptsBatch(toUpload, userId);
          if (!cancelled && syncRes.ok && syncRes.attempts) {
            setAttemptsMap((prev) => {
              const merged = { ...prev };
              for (const srv of syncRes.attempts!) {
                merged[srv.id] = merged[srv.id]
                  ? mergeAttemptRecords(merged[srv.id], srv, questionMap)
                  : srv;
              }
              return merged;
            });
            setPendingSyncIds((prev) => prev.filter((id) => !uploadedIds.has(id)));
            setSyncState({
              status: 'synced',
              pendingCount: 0,
              lastSyncedAt: Date.now(),
              lastError: null,
            });
          }
        } else {
          setPendingSyncIds([]);
          setSyncState({
            status: 'synced',
            pendingCount: 0,
            lastSyncedAt: Date.now(),
            lastError: null,
          });
        }
      } else {
        setSyncState((prev) => ({
          ...prev,
          status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'pending_retry',
        }));
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [userId, questionMap]);

  // Automatic exponential-backoff retry for pending sync items + online event listener
  useEffect(() => {
    const onOnline = () => {
      retryAttemptCountRef.current = 0;
      void flushPendingQueue();
    };
    const onOffline = () => {
      setSyncState((prev) => ({ ...prev, status: 'offline' }));
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushPendingQueue]);

  useEffect(() => {
    if (pendingSyncIds.length === 0) return;
    const attemptNo = retryAttemptCountRef.current;
    const delayMs = Math.min(30000, 3000 * Math.pow(2, attemptNo));
    const timer = window.setTimeout(() => {
      retryAttemptCountRef.current = Math.min(attemptNo + 1, 5);
      void flushPendingQueue();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [pendingSyncIds, flushPendingQueue]);

  // Sync active session to localStorage + attemptsMap + server
  const lastLocalSessionSaveRef = useRef<number>(0);
  const lastServerTimerSyncRef = useRef<number>(0);

  const commitSessionSnapshot = useCallback(
    (sess: QuizSession, syncTiming: 'immediate' | 'debounced' | 'none') => {
      saveSession(sess);
      lastLocalSessionSaveRef.current = Date.now();
      const attempt = sessionToAttempt(sess, userId, chapterMap, questionMap);
      setAttemptsMap((prev) => {
        const existing = prev[attempt.id];
        if (existing?.status === 'submitted' && attempt.status !== 'submitted') {
          return prev;
        }
        return { ...prev, [attempt.id]: attempt };
      });
      markAttemptPending(attempt.id);

      if (syncTiming === 'immediate') {
        if (debounceTimerRef.current) {
          window.clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
        void syncSingleAttemptNow(attempt);
      } else if (syncTiming === 'debounced') {
        if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void syncSingleAttemptNow(attempt);
        }, 250);
      }
    },
    [userId, chapterMap, questionMap, markAttemptPending, syncSingleAttemptNow]
  );

  // Persist non-timer session updates immediately
  const prevNonTimerSigRef = useRef<string>('');
  useEffect(() => {
    if (!session) {
      saveSession(null);
      lastLocalSessionSaveRef.current = 0;
      prevNonTimerSigRef.current = '';
      return;
    }
    const sig = `${session.id}:${session.version ?? 1}:${session.currentIndex}:${session.view}:${session.testFinished}`;
    if (sig !== prevNonTimerSigRef.current) {
      prevNonTimerSigRef.current = sig;
      // If user is typing NAT, commitSessionSnapshot is called with debounced in handleChangeAnswer;
      // here we ensure localStorage & attemptsMap always stay in sync immediately.
      saveSession(session);
      lastLocalSessionSaveRef.current = Date.now();
    }
  }, [session]);

  // Periodically flush timer ticks locally (every 2s) and to server (every 10s)
  useEffect(() => {
    if (!session || session.testFinished) return;
    const now = Date.now();
    if (now - lastLocalSessionSaveRef.current >= 2000) {
      saveSession(session);
      lastLocalSessionSaveRef.current = now;
      const attempt = sessionToAttempt(session, userId, chapterMap, questionMap);
      setAttemptsMap((prev) => ({ ...prev, [attempt.id]: attempt }));
    }
    if (now - lastServerTimerSyncRef.current >= 10000) {
      lastServerTimerSyncRef.current = now;
      const attempt = sessionToAttempt(session, userId, chapterMap, questionMap);
      markAttemptPending(attempt.id);
      void syncSingleAttemptNow(attempt);
    }
  }, [
    session?.elapsedSeconds,
    session?.testFinished,
    session,
    userId,
    chapterMap,
    questionMap,
    markAttemptPending,
    syncSingleAttemptNow,
  ]);

  // Flush progress reliably when closing tab, hiding page, or shutting down browser
  useEffect(() => {
    const flushNow = () => {
      const cur = sessionRef.current;
      if (!cur) return;
      saveSession(cur);
      const attempt = sessionToAttempt(cur, userId, chapterMap, questionMap);
      const nextMap = { ...attemptsMapRef.current, [attempt.id]: attempt };
      saveLocalAttempts(nextMap);
      flushAttemptKeepalive(attempt);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushNow();
    };

    window.addEventListener('pagehide', flushNow);
    window.addEventListener('beforeunload', flushNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      window.removeEventListener('beforeunload', flushNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId, chapterMap, questionMap]);

  const bookmarkSet = useMemo(() => new Set(stats.bookmarks), [stats.bookmarks]);

  const allAttemptsList = useMemo(
    () =>
      Object.values(attemptsMap).sort((a, b) => {
        const ta = a.submittedAt ?? a.updatedAt ?? a.startedAt;
        const tb = b.submittedAt ?? b.updatedAt ?? b.startedAt;
        return tb - ta;
      }),
    [attemptsMap]
  );

  const inProgressCount = useMemo(
    () => allAttemptsList.filter((a) => a.status === 'in_progress').length,
    [allAttemptsList]
  );

  const sessionQuestions = useMemo(() => {
    if (!session) return [];
    return session.questionIds.map((id) => questionMap[id]).filter(Boolean);
  }, [session, questionMap]);

  const currentQuestion =
    session && sessionQuestions[session.currentIndex]
      ? sessionQuestions[session.currentIndex]
      : undefined;

  const toggleTheme = useCallback(() => {
    setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }));
  }, []);

  const toggleSound = useCallback(() => {
    setPrefs((p) => ({ ...p, soundEnabled: !p.soundEnabled }));
  }, []);

  const toggleFontSize = useCallback(() => {
    setPrefs((p) => ({ ...p, fontSize: p.fontSize === 'large' ? 'normal' : 'large' }));
  }, []);

  const toggleSnow = useCallback(() => {
    setPrefs((p) => ({ ...p, snowEnabled: !p.snowEnabled }));
  }, []);

  const toggleLights = useCallback(() => {
    setPrefs((p) => ({ ...p, lightsEnabled: !p.lightsEnabled }));
  }, []);

  const startQuiz = useCallback(
    ({
      scopeId,
      scopeLabel,
      questionIds,
      mode,
      revisionFilter,
      durationMinutes,
      initialIndex = 0,
    }: {
      scopeId: string;
      scopeLabel: string;
      questionIds: string[];
      mode: QuizMode;
      revisionFilter?: RevisionFilter;
      durationMinutes?: number | null;
      initialIndex?: number;
    }) => {
      if (questionIds.length === 0) return;

      // Flush any previous active session before starting a new one (never overwrite its AttemptRecord!)
      if (sessionRef.current && !sessionRef.current.testFinished) {
        commitSessionSnapshot(
          { ...sessionRef.current, view: 'home', updatedAt: Date.now() },
          'immediate'
        );
      }

      const now = Date.now();
      const uniqueId = `att_${now}_${Math.random().toString(36).slice(2, 7)}`;
      const durationSec = durationMinutes ? durationMinutes * 60 : null;
      const newSession: QuizSession = {
        id: uniqueId,
        mode,
        revisionFilter,
        scopeId,
        scopeLabel,
        questionIds,
        currentIndex: Math.max(0, Math.min(initialIndex, questionIds.length - 1)),
        answers: {},
        submitted: {},
        skipped: {},
        markedForReview: {},
        responseTimestamps: {},
        testFinished: false,
        elapsedSeconds: 0,
        countdownSeconds: durationSec,
        durationSeconds: durationSec,
        view: 'quiz',
        startedAt: now,
        submittedAt: null,
        version: 1,
        updatedAt: now,
      };
      setSession(newSession);
      commitSessionSnapshot(newSession, 'immediate');
      setActiveView('quiz');
      setMobilePaletteOpen(false);
      setCalcOpen(false);
      setStreak(0);
      window.scrollTo(0, 0);
    },
    [commitSessionSnapshot]
  );

  const handleGoHome = useCallback(() => {
    if (sessionRef.current) {
      if (sessionRef.current.testFinished) {
        // Completed attempt is already saved permanently in attemptsMap + DB; clear only transient active session
        setSession(null);
        saveSession(null);
      } else {
        const updated: QuizSession = {
          ...sessionRef.current,
          view: 'home',
          version: (sessionRef.current.version ?? 1) + 1,
          updatedAt: Date.now(),
        };
        setSession(updated);
        commitSessionSnapshot(updated, 'immediate');
      }
    }
    setActiveView('home');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    setShortcutsOpen(false);
  }, [commitSessionSnapshot]);

  const handleOpenAttempts = useCallback(() => {
    if (sessionRef.current && !sessionRef.current.testFinished && activeView === 'quiz') {
      const updated: QuizSession = {
        ...sessionRef.current,
        view: 'home',
        version: (sessionRef.current.version ?? 1) + 1,
        updatedAt: Date.now(),
      };
      setSession(updated);
      commitSessionSnapshot(updated, 'immediate');
    } else if (sessionRef.current?.testFinished) {
      setSession(null);
      saveSession(null);
    }
    setActiveView('attempts');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    setShortcutsOpen(false);
    window.scrollTo(0, 0);
  }, [activeView, commitSessionSnapshot]);

  const handleResumeSession = useCallback(() => {
    if (!sessionRef.current) return;
    const targetView = sessionRef.current.testFinished ? 'results' : 'quiz';
    const updated: QuizSession = {
      ...sessionRef.current,
      view: targetView,
      updatedAt: Date.now(),
    };
    setSession(updated);
    saveSession(updated);
    setActiveView(targetView);
  }, []);

  const handleResumeAttempt = useCallback(
    (attemptId: string) => {
      const att = attemptsMapRef.current[attemptId];
      if (!att || att.status === 'submitted') return;
      const restored = attemptToSession(att, 'quiz');
      setSession(restored);
      saveSession(restored);
      setActiveView('quiz');
      setMobilePaletteOpen(false);
      setCalcOpen(false);
      setStreak(0);
      window.scrollTo(0, 0);
    },
    []
  );

  const handleViewAttemptReview = useCallback((attemptId: string) => {
    if (!attemptsMapRef.current[attemptId]) return;
    setReviewAttemptId(attemptId);
    setActiveView('attempt_review');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    window.scrollTo(0, 0);
  }, []);

  const handleChangeAnswer = useCallback(
    (ans: UserAnswer | undefined) => {
      if (!sessionRef.current || !currentQuestion) return;
      const qid = currentQuestion.id;
      const now = Date.now();
      const prev = sessionRef.current;
      const nextAnswers = { ...prev.answers };
      const nextSkipped = { ...prev.skipped };
      if (ans === undefined) {
        delete nextAnswers[qid];
      } else {
        nextAnswers[qid] = ans;
        delete nextSkipped[qid];
      }
      const updated: QuizSession = {
        ...prev,
        answers: nextAnswers,
        skipped: nextSkipped,
        responseTimestamps: { ...(prev.responseTimestamps || {}), [qid]: now },
        version: (prev.version ?? 1) + 1,
        updatedAt: now,
      };
      setSession(updated);
      commitSessionSnapshot(updated, currentQuestion.type === 'NAT' ? 'debounced' : 'immediate');
    },
    [currentQuestion, commitSessionSnapshot]
  );

  const handleToggleMarkForReview = useCallback(() => {
    if (!sessionRef.current || !currentQuestion || sessionRef.current.testFinished) return;
    const qid = currentQuestion.id;
    const now = Date.now();
    const prev = sessionRef.current;
    const nextMarked = { ...(prev.markedForReview || {}) };
    if (nextMarked[qid]) {
      delete nextMarked[qid];
    } else {
      nextMarked[qid] = true;
    }
    const updated: QuizSession = {
      ...prev,
      markedForReview: nextMarked,
      responseTimestamps: { ...(prev.responseTimestamps || {}), [qid]: now },
      version: (prev.version ?? 1) + 1,
      updatedAt: now,
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');
  }, [currentQuestion, commitSessionSnapshot]);

  const handleSubmitAnswer = useCallback(() => {
    if (!sessionRef.current || !currentQuestion) return;
    const qid = currentQuestion.id;
    const ans = sessionRef.current.answers[qid];
    if (!isAnswerProvided(currentQuestion, ans)) return;

    const correct = checkAnswer(currentQuestion, ans);
    if (correct) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      if (nextStreak >= 3 && (nextStreak % 3 === 0 || nextStreak === 5 || nextStreak === 10)) {
        playStreakFanfare(prefs.soundEnabled);
        triggerFestiveBurst({ kind: 'streak', count: 44, y: 0.22 });
      } else {
        playCorrectSound(prefs.soundEnabled);
        triggerFestiveBurst({ kind: 'sparkle', count: 22, y: 0.42 });
      }
    } else {
      playIncorrectSound(prefs.soundEnabled);
      setStreak(0);
    }

    const now = Date.now();
    const prev = sessionRef.current;
    const nextSkipped = { ...prev.skipped };
    delete nextSkipped[qid];
    const updated: QuizSession = {
      ...prev,
      submitted: { ...prev.submitted, [qid]: true },
      skipped: nextSkipped,
      responseTimestamps: { ...(prev.responseTimestamps || {}), [qid]: now },
      version: (prev.version ?? 1) + 1,
      updatedAt: now,
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');

    setStats((prevStats) => {
      const existing = prevStats.attempts[qid];
      return {
        ...prevStats,
        attempts: {
          ...prevStats.attempts,
          [qid]: {
            lastCorrect: correct,
            lastAnswer: ans,
            attempts: (existing?.attempts || 0) + 1,
            updatedAt: now,
          },
        },
      };
    });
  }, [currentQuestion, prefs.soundEnabled, streak, commitSessionSnapshot]);

  const handleSkip = useCallback(() => {
    if (!sessionRef.current || !currentQuestion) return;
    const qid = currentQuestion.id;
    const now = Date.now();
    const prev = sessionRef.current;
    const nextIndex = Math.min(prev.currentIndex + 1, prev.questionIds.length - 1);
    const updated: QuizSession = {
      ...prev,
      skipped: { ...prev.skipped, [qid]: true },
      currentIndex: nextIndex,
      responseTimestamps: { ...(prev.responseTimestamps || {}), [qid]: now },
      version: (prev.version ?? 1) + 1,
      updatedAt: now,
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');
  }, [currentQuestion, commitSessionSnapshot]);

  const handlePrev = useCallback(() => {
    if (!sessionRef.current) return;
    const prev = sessionRef.current;
    const nextIndex = Math.max(0, prev.currentIndex - 1);
    if (nextIndex === prev.currentIndex) return;
    const updated: QuizSession = {
      ...prev,
      currentIndex: nextIndex,
      version: (prev.version ?? 1) + 1,
      updatedAt: Date.now(),
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [commitSessionSnapshot]);

  const handleNext = useCallback(() => {
    if (!sessionRef.current) return;
    const prev = sessionRef.current;
    const nextIndex = Math.min(prev.questionIds.length - 1, prev.currentIndex + 1);
    if (nextIndex === prev.currentIndex) return;
    const updated: QuizSession = {
      ...prev,
      currentIndex: nextIndex,
      version: (prev.version ?? 1) + 1,
      updatedAt: Date.now(),
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [commitSessionSnapshot]);

  const handleJumpTo = useCallback(
    (idx: number) => {
      if (!sessionRef.current) return;
      const prev = sessionRef.current;
      const nextIndex = Math.max(0, Math.min(idx, prev.questionIds.length - 1));
      const updated: QuizSession = {
        ...prev,
        currentIndex: nextIndex,
        version: (prev.version ?? 1) + 1,
        updatedAt: Date.now(),
      };
      setSession(updated);
      commitSessionSnapshot(updated, 'immediate');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [commitSessionSnapshot]
  );

  const handleJumpNextUndone = useCallback(() => {
    if (!session || sessionQuestions.length === 0) return;
    const total = sessionQuestions.length;
    const reveal = session.mode !== 'test' || session.testFinished;
    for (let offset = 1; offset <= total; offset++) {
      const idx = (session.currentIndex + offset) % total;
      const q = sessionQuestions[idx];
      const isDone = reveal
        ? !!session.submitted[q.id]
        : isAnswerProvided(q, session.answers[q.id]);
      if (!isDone) {
        handleJumpTo(idx);
        return;
      }
    }
  }, [session, sessionQuestions, handleJumpTo]);

  const handleToggleBookmark = useCallback(() => {
    if (!currentQuestion) return;
    const qid = currentQuestion.id;
    setStats((prev) => {
      const exists = prev.bookmarks.includes(qid);
      const nextBookmarks = exists
        ? prev.bookmarks.filter((id) => id !== qid)
        : [...prev.bookmarks, qid];
      return { ...prev, bookmarks: nextBookmarks };
    });
  }, [currentQuestion]);

  const handleFinishQuiz = useCallback(() => {
    const cur = sessionRef.current;
    if (!cur) return;
    const now = Date.now();
    const qs = cur.questionIds.map((id) => questionMap[id]).filter(Boolean);

    setStats((prev) => {
      const nextAttempts = { ...prev.attempts };
      for (const q of qs) {
        const ans = cur.answers[q.id];
        if (isAnswerProvided(q, ans) && (cur.mode === 'test' || !cur.submitted[q.id])) {
          const ok = checkAnswer(q, ans);
          const existing = nextAttempts[q.id];
          nextAttempts[q.id] = {
            lastCorrect: ok,
            lastAnswer: ans,
            attempts: (existing?.attempts || 0) + 1,
            updatedAt: now,
          };
        }
      }
      return { ...prev, attempts: nextAttempts };
    });

    const updated: QuizSession = {
      ...cur,
      testFinished: true,
      view: 'results',
      submittedAt: cur.submittedAt ?? now,
      version: (cur.version ?? 1) + 1,
      updatedAt: now,
    };
    setSession(updated);
    commitSessionSnapshot(updated, 'immediate');
    setActiveView('results');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    playGiftUnwrapSound(prefs.soundEnabled);
    triggerFestiveBurst({ kind: 'gift', count: 46, y: 0.25 });
    window.scrollTo(0, 0);
  }, [questionMap, prefs.soundEnabled, commitSessionSnapshot]);

  // Quiz elapsed / countdown timer
  useEffect(() => {
    if (activeView !== 'quiz' || !session || session.testFinished) return;
    const timer = window.setInterval(() => {
      setSession((prev) => {
        if (!prev || prev.view !== 'quiz' || prev.testFinished) return prev;
        const nextElapsed = prev.elapsedSeconds + 1;
        const nextCountdown =
          typeof prev.countdownSeconds === 'number' ? Math.max(0, prev.countdownSeconds - 1) : null;
        return {
          ...prev,
          elapsedSeconds: nextElapsed,
          countdownSeconds: nextCountdown,
          updatedAt: Date.now(),
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeView, session?.id, session?.testFinished]);

  // Auto-submit if countdown reaches 0
  useEffect(() => {
    if (
      activeView === 'quiz' &&
      session &&
      !session.testFinished &&
      typeof session.countdownSeconds === 'number' &&
      session.countdownSeconds <= 0
    ) {
      handleFinishQuiz();
    }
  }, [activeView, session?.countdownSeconds, session?.testFinished, handleFinishQuiz]);

  // Keyboard shortcuts during Quiz
  useEffect(() => {
    if (activeView !== 'quiz' || !session || !currentQuestion) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (inInput) return;

      const locked =
        (session.mode !== 'test' && !!session.submitted[currentQuestion.id]) || session.testFinished;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
        return;
      }
      if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleToggleBookmark();
        return;
      }
      if (e.key.toLowerCase() === 'm' && !session.testFinished) {
        e.preventDefault();
        handleToggleMarkForReview();
        return;
      }
      if (e.key.toLowerCase() === 's' && !locked) {
        e.preventDefault();
        handleSkip();
        return;
      }
      if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setCalcOpen((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === 'u') {
        e.preventDefault();
        handleJumpNextUndone();
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (!locked && currentQuestion.type !== 'NAT' && currentQuestion.options) {
        const keyMap: Record<string, 'A' | 'B' | 'C' | 'D'> = {
          '1': 'A',
          '2': 'B',
          '3': 'C',
          '4': 'D',
          a: 'A',
          b: 'B',
          c: 'C',
          d: 'D',
        };
        const numMap: Record<string, 'A' | 'B' | 'C' | 'D'> = {
          '1': 'A',
          '2': 'B',
          '3': 'C',
          '4': 'D',
        };
        const optKey = numMap[e.key] || (e.shiftKey ? keyMap[e.key.toLowerCase()] : undefined);
        if (optKey) {
          e.preventDefault();
          if (currentQuestion.type === 'MCQ') {
            handleChangeAnswer(optKey);
          } else {
            const cur = Array.isArray(session.answers[currentQuestion.id])
              ? (session.answers[currentQuestion.id] as string[])
              : [];
            const next = cur.includes(optKey)
              ? cur.filter((x) => x !== optKey)
              : [...cur, optKey].sort();
            handleChangeAnswer(next.length > 0 ? next : undefined);
          }
          return;
        }
      }

      if (e.key === 'Enter' && session.mode !== 'test' && !locked) {
        if (isAnswerProvided(currentQuestion, session.answers[currentQuestion.id])) {
          e.preventDefault();
          handleSubmitAnswer();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    session,
    currentQuestion,
    handlePrev,
    handleNext,
    handleToggleBookmark,
    handleToggleMarkForReview,
    handleSkip,
    handleJumpNextUndone,
    handleChangeAnswer,
    handleSubmitAnswer,
  ]);

  // Live score & progress bar calculation for active quiz
  const quizHud = useMemo(() => {
    if (!session) return { progressPct: 0, answered: 0, score: 0, maxScore: 0 };
    const total = sessionQuestions.length;
    let answered = 0;
    let score = 0;
    let maxScore = 0;
    for (const q of sessionQuestions) {
      maxScore += q.marks;
      const ans = session.answers[q.id];
      const countIt = session.mode === 'test' ? isAnswerProvided(q, ans) : !!session.submitted[q.id];
      if (countIt) {
        answered++;
        if (session.mode !== 'test' || session.testFinished) {
          score += getQuestionEarnedMarks(q, ans);
        }
      }
    }
    const progressPct = total > 0 ? Math.round((answered / total) * 100) : 0;
    return { progressPct, answered, score, maxScore };
  }, [session, sessionQuestions]);

  const resumeAvailable = activeView === 'home' && session !== null && !session.testFinished;

  const isTimed = session && typeof session.countdownSeconds === 'number';
  const timerUrgent =
    isTimed && typeof session?.countdownSeconds === 'number' && session.countdownSeconds <= 300;
  const timerWarn =
    isTimed &&
    typeof session?.countdownSeconds === 'number' &&
    session.countdownSeconds > 300 &&
    session.countdownSeconds <= 900;

  const reviewedAttempt = reviewAttemptId ? attemptsMap[reviewAttemptId] : undefined;

  return (
    <div className="app-shell">
      <SnowfallOverlay snowEnabled={prefs.snowEnabled} theme={prefs.theme} />
      <FestiveCornerScene enabled={prefs.snowEnabled} soundEnabled={prefs.soundEnabled} />

      <Header
        view={activeView}
        mode={session?.mode}
        scopeLabel={
          activeView === 'attempt_review' ? reviewedAttempt?.scopeLabel : session?.scopeLabel
        }
        attemptsCount={allAttemptsList.length}
        inProgressCount={inProgressCount}
        theme={prefs.theme}
        soundEnabled={prefs.soundEnabled}
        fontSize={prefs.fontSize}
        snowEnabled={prefs.snowEnabled}
        lightsEnabled={prefs.lightsEnabled}
        onToggleTheme={toggleTheme}
        onToggleSound={toggleSound}
        onToggleFontSize={toggleFontSize}
        onToggleSnow={toggleSnow}
        onToggleLights={toggleLights}
        onGoHome={handleGoHome}
        onOpenAttempts={handleOpenAttempts}
      />

      {activeView === 'home' && (
        <ChapterSelect
          chapters={ALL_CHAPTERS}
          questions={ALL_QUESTIONS}
          stats={stats}
          soundEnabled={prefs.soundEnabled}
          savedSession={resumeAvailable ? session : null}
          attempts={allAttemptsList}
          onResumeSession={handleResumeSession}
          onResumeAttempt={handleResumeAttempt}
          onOpenAttempts={handleOpenAttempts}
          onStartQuiz={startQuiz}
          onImportStats={(next) => setStats(next)}
          onResetStats={() => {
            setStats({ attempts: {}, bookmarks: [] });
            setSession(null);
            saveSession(null);
          }}
        />
      )}

      {activeView === 'attempts' && (
        <MyAttemptsPage
          attempts={allAttemptsList}
          questionMap={questionMap}
          syncState={syncState}
          onRetrySync={() => void flushPendingQueue()}
          onResumeAttempt={handleResumeAttempt}
          onViewAttemptReview={handleViewAttemptReview}
          onBackToChapters={() => setActiveView('home')}
        />
      )}

      {activeView === 'attempt_review' && reviewedAttempt && (
        <AttemptReviewPage
          attempt={reviewedAttempt}
          questionMap={questionMap}
          onBackToAttempts={() => setActiveView('attempts')}
        />
      )}

      {activeView === 'quiz' && session && currentQuestion && (
        <main className="container quiz-page">
          {/* Top Progress & Score HUD */}
          <div className="quiz-hud">
            <div className="hud-row">
              <div className="hud-counter">
                <strong>
                  Question {session.currentIndex + 1} of {sessionQuestions.length}
                </strong>
                <span className="hud-answered">
                  ({quizHud.answered} {session.mode === 'test' ? 'answered' : 'submitted'})
                </span>
              </div>

              <div className="hud-stats">
                <span
                  className={`hud-chip sync-chip sync-${syncState.status}`}
                  title={
                    syncState.status === 'synced'
                      ? 'Progress saved locally and synced to server database'
                      : syncState.lastError || 'Progress saved locally; syncing with server'
                  }
                >
                  {syncState.status === 'synced' ? (
                    <>
                      <Cloud size={13} /> Saved
                    </>
                  ) : syncState.status === 'syncing' ? (
                    <>
                      <RefreshCw size={13} className="spin-icon" /> Saving...
                    </>
                  ) : (
                    <>
                      <CloudOff size={13} />{' '}
                      {syncState.status === 'offline' ? 'Saved Offline' : 'Sync Pending'}
                    </>
                  )}
                </span>

                {session.mode !== 'test' && streak >= 2 && (
                  <span className="hud-chip hud-streak fade-in" title="Consecutive correct answers">
                    <Flame size={14} />{' '}
                    {streak >= 10
                      ? `${streak} Santa Mode!`
                      : streak >= 5
                      ? `${streak} Cocoa Streak`
                      : `${streak} Sleigh Streak`}
                  </span>
                )}

                {session.mode !== 'test' || session.testFinished ? (
                  <span className="hud-chip hud-score">
                    <Trophy size={14} /> Score: {formatMarksValue(quizHud.score)} / {quizHud.maxScore}
                  </span>
                ) : (
                  <span className="hud-chip hud-test-note">Answers hidden until submission</span>
                )}

                <span
                  className={`hud-chip ${
                    timerUrgent ? 'hud-timer-danger' : timerWarn ? 'hud-timer-warn' : ''
                  }`}
                  title={isTimed ? 'Time Remaining' : 'Elapsed Time'}
                >
                  <Clock size={14} />
                  {isTimed
                    ? `Left ${formatClock(session.countdownSeconds ?? 0)}`
                    : formatClock(session.elapsedSeconds)}
                </span>

                <button
                  type="button"
                  className={`btn btn-sm ${calcOpen ? 'btn-primary' : 'btn-ghost'}`}
                  onClick={() => setCalcOpen((v) => !v)}
                  title="Virtual Scientific Calculator (Shortcut: C)"
                >
                  <CalcIcon size={15} />
                  <span className="hide-xs">Calculator</span>
                </button>

                <button
                  type="button"
                  className={`btn btn-sm ${shortcutsOpen ? 'btn-primary' : 'btn-ghost'} hide-xs`}
                  onClick={() => setShortcutsOpen((v) => !v)}
                  title="Keyboard Shortcuts (?)"
                >
                  <HelpCircle size={15} />
                </button>

                <button
                  type="button"
                  className="btn btn-sm btn-ghost show-mobile-only"
                  onClick={() => setMobilePaletteOpen(true)}
                >
                  <LayoutGrid size={15} /> Grid
                </button>
              </div>
            </div>

            {shortcutsOpen && (
              <div className="shortcuts-bar fade-in">
                <span><strong>1–4</strong> Select option A–D</span>
                <span><strong>Enter</strong> Submit answer</span>
                <span><strong>&larr; / &rarr;</strong> Previous / Next</span>
                <span><strong>M</strong> Mark for Review</span>
                <span><strong>B</strong> Bookmark</span>
                <span><strong>S</strong> Skip</span>
                <span><strong>U</strong> Next Undone</span>
                <span><strong>C</strong> Calculator</span>
              </div>
            )}

            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={quizHud.progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="progress-fill" style={{ width: `${quizHud.progressPct}%` }} />
            </div>
          </div>

          <Calculator
            open={calcOpen}
            onClose={() => setCalcOpen(false)}
            canPasteNat={
              currentQuestion.type === 'NAT' &&
              !((session.mode !== 'test' && !!session.submitted[currentQuestion.id]) || session.testFinished)
            }
            onPasteNat={(val) => handleChangeAnswer(val)}
          />

          <div className="quiz-layout">
            <div className="quiz-main-col">
              <QuestionCard
                question={currentQuestion}
                index={session.currentIndex}
                total={sessionQuestions.length}
                mode={session.mode}
                testFinished={session.testFinished}
                answer={session.answers[currentQuestion.id]}
                isSubmitted={!!session.submitted[currentQuestion.id]}
                isBookmarked={bookmarkSet.has(currentQuestion.id)}
                isMarkedForReview={!!session.markedForReview?.[currentQuestion.id]}
                onChangeAnswer={handleChangeAnswer}
                onSubmitAnswer={handleSubmitAnswer}
                onPrev={handlePrev}
                onNext={handleNext}
                onSkip={handleSkip}
                onToggleBookmark={handleToggleBookmark}
                onToggleMarkForReview={handleToggleMarkForReview}
                onFinishQuiz={handleFinishQuiz}
                onOpenPalette={() => setMobilePaletteOpen(true)}
              />

              {(session.mode !== 'test' && session.submitted[currentQuestion.id]) ||
              session.testFinished ? (
                <SolutionPanel
                  question={currentQuestion}
                  userAnswer={session.answers[currentQuestion.id]}
                />
              ) : null}
            </div>

            <QuestionPalette
              questions={sessionQuestions}
              currentIndex={session.currentIndex}
              mode={session.mode}
              testFinished={session.testFinished}
              answers={session.answers}
              submitted={session.submitted}
              skipped={session.skipped}
              markedForReview={session.markedForReview}
              bookmarks={bookmarkSet}
              onJumpTo={handleJumpTo}
              onJumpNextUndone={handleJumpNextUndone}
              onFinishQuiz={handleFinishQuiz}
              mobileOpen={mobilePaletteOpen}
              onCloseMobile={() => setMobilePaletteOpen(false)}
            />
          </div>
        </main>
      )}

      {activeView === 'results' && session && (
        <ResultsScreen
          scopeLabel={session.scopeLabel}
          mode={session.mode}
          questions={sessionQuestions}
          answers={session.answers}
          skipped={session.skipped}
          bookmarks={bookmarkSet}
          elapsedSeconds={session.elapsedSeconds}
          onRetryIncorrect={(ids) =>
            startQuiz({
              scopeId: `${session.scopeId}_retry_incorrect`,
              scopeLabel: `${session.scopeLabel} — Retry Incorrect`,
              questionIds: ids,
              mode: 'practice',
            })
          }
          onRetryBookmarked={(ids) =>
            startQuiz({
              scopeId: `${session.scopeId}_retry_bookmarked`,
              scopeLabel: `${session.scopeLabel} — Bookmarked`,
              questionIds: ids,
              mode: 'revision',
              revisionFilter: 'bookmarked',
            })
          }
          onRestartAll={() =>
            startQuiz({
              scopeId: session.scopeId,
              scopeLabel: session.scopeLabel,
              questionIds: session.questionIds,
              mode: session.mode,
              revisionFilter: session.revisionFilter,
            })
          }
          onOpenAttemptReview={() => handleViewAttemptReview(session.id)}
          onOpenAttempts={handleOpenAttempts}
          onBackToChapters={() => {
            setSession(null);
            saveSession(null);
            setActiveView('home');
          }}
        />
      )}
    </div>
  );
};

export default App;
