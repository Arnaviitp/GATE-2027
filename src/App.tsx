import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calculator as CalcIcon, Clock, Flame, HelpCircle, LayoutGrid, Trophy } from 'lucide-react';
import chaptersData from './data/chapters.json';
import questionsData from './data/questions.json';
import type {
  Chapter,
  GlobalStats,
  Question,
  QuizMode,
  QuizSession,
  RevisionFilter,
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
  loadGlobalStats,
  loadPreferences,
  loadSession,
  saveGlobalStats,
  savePreferences,
  saveSession,
} from './utils/storage';
import { Header } from './components/Header';
import { ChapterSelect } from './components/ChapterSelect';
import { QuestionCard } from './components/QuestionCard';
import { SolutionPanel } from './components/SolutionPanel';
import { QuestionPalette } from './components/QuestionPalette';
import { ResultsScreen } from './components/ResultsScreen';
import { Calculator } from './components/Calculator';

const ALL_CHAPTERS = chaptersData as unknown as Chapter[];
const ALL_QUESTIONS = questionsData as unknown as Question[];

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

export const App: React.FC = () => {
  const questionMap = useMemo(() => {
    const map: Record<string, Question> = {};
    for (const q of ALL_QUESTIONS) map[q.id] = q;
    return map;
  }, []);

  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [stats, setStats] = useState<GlobalStats>(() => loadGlobalStats());
  const [session, setSession] = useState<QuizSession | null>(() => loadSession());
  const [activeView, setActiveView] = useState<'home' | 'quiz' | 'results'>(() => {
    const restored = loadSession();
    return restored ? restored.view : 'home';
  });
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [streak, setStreak] = useState(0);

  // Sync theme & font size to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    document.documentElement.setAttribute('data-font', prefs.fontSize);
    savePreferences(prefs);
  }, [prefs]);

  // Persist stats
  useEffect(() => {
    saveGlobalStats(stats);
  }, [stats]);

  // Persist active session (throttle timer-only ticks to avoid 1Hz JSON.stringify stutter on 803-Q decks)
  const lastSavedRef = useRef<number>(0);
  useEffect(() => {
    if (!session) {
      saveSession(null);
      lastSavedRef.current = 0;
      return;
    }
    saveSession(session);
    lastSavedRef.current = Date.now();
  }, [
    session?.id,
    session?.currentIndex,
    session?.answers,
    session?.submitted,
    session?.skipped,
    session?.testFinished,
    session?.view,
  ]);

  useEffect(() => {
    if (!session) return;
    const now = Date.now();
    if (now - lastSavedRef.current >= 5000) {
      saveSession(session);
      lastSavedRef.current = now;
    }
  }, [session?.elapsedSeconds]);

  const bookmarkSet = useMemo(() => new Set(stats.bookmarks), [stats.bookmarks]);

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
      const newSession: QuizSession = {
        id: `${Date.now()}`,
        mode,
        revisionFilter,
        scopeId,
        scopeLabel,
        questionIds,
        currentIndex: Math.max(0, Math.min(initialIndex, questionIds.length - 1)),
        answers: {},
        submitted: {},
        skipped: {},
        testFinished: false,
        elapsedSeconds: 0,
        countdownSeconds: durationMinutes ? durationMinutes * 60 : null,
        view: 'quiz',
        updatedAt: Date.now(),
      };
      setSession(newSession);
      setActiveView('quiz');
      setMobilePaletteOpen(false);
      setCalcOpen(false);
      setStreak(0);
      window.scrollTo(0, 0);
    },
    []
  );

  const handleGoHome = useCallback(() => {
    setSession((prev) => (prev ? { ...prev, view: 'home', updatedAt: Date.now() } : null));
    setActiveView('home');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    setShortcutsOpen(false);
  }, []);

  const handleResumeSession = useCallback(() => {
    if (!session) return;
    const targetView = session.testFinished ? 'results' : 'quiz';
    setSession((prev) => (prev ? { ...prev, view: targetView, updatedAt: Date.now() } : null));
    setActiveView(targetView);
  }, [session]);

  const handleDiscardSession = useCallback(() => {
    setSession(null);
    setActiveView('home');
  }, []);

  const handleChangeAnswer = useCallback(
    (ans: UserAnswer | undefined) => {
      if (!session || !currentQuestion) return;
      const qid = currentQuestion.id;
      setSession((prev) => {
        if (!prev) return prev;
        const nextAnswers = { ...prev.answers };
        const nextSkipped = { ...prev.skipped };
        if (ans === undefined) {
          delete nextAnswers[qid];
        } else {
          nextAnswers[qid] = ans;
          delete nextSkipped[qid];
        }
        return { ...prev, answers: nextAnswers, skipped: nextSkipped, updatedAt: Date.now() };
      });
    },
    [session, currentQuestion]
  );

  const handleSubmitAnswer = useCallback(() => {
    if (!session || !currentQuestion) return;
    const qid = currentQuestion.id;
    const ans = session.answers[qid];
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

    setSession((prev) => {
      if (!prev) return prev;
      const nextSkipped = { ...prev.skipped };
      delete nextSkipped[qid];
      return {
        ...prev,
        submitted: { ...prev.submitted, [qid]: true },
        skipped: nextSkipped,
        updatedAt: Date.now(),
      };
    });

    setStats((prev) => {
      const existing = prev.attempts[qid];
      return {
        ...prev,
        attempts: {
          ...prev.attempts,
          [qid]: {
            lastCorrect: correct,
            lastAnswer: ans,
            attempts: (existing?.attempts || 0) + 1,
            updatedAt: Date.now(),
          },
        },
      };
    });
  }, [session, currentQuestion, prefs.soundEnabled, streak]);

  const handleSkip = useCallback(() => {
    if (!session || !currentQuestion) return;
    const qid = currentQuestion.id;
    setSession((prev) => {
      if (!prev) return prev;
      const nextIndex = Math.min(prev.currentIndex + 1, prev.questionIds.length - 1);
      return {
        ...prev,
        skipped: { ...prev.skipped, [qid]: true },
        currentIndex: nextIndex,
        updatedAt: Date.now(),
      };
    });
  }, [session, currentQuestion]);

  const handlePrev = useCallback(() => {
    setSession((prev) => {
      if (!prev) return prev;
      return { ...prev, currentIndex: Math.max(0, prev.currentIndex - 1), updatedAt: Date.now() };
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleNext = useCallback(() => {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        currentIndex: Math.min(prev.questionIds.length - 1, prev.currentIndex + 1),
        updatedAt: Date.now(),
      };
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleJumpTo = useCallback((idx: number) => {
    setSession((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        currentIndex: Math.max(0, Math.min(idx, prev.questionIds.length - 1)),
        updatedAt: Date.now(),
      };
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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
    if (!session) return;
    setStats((prev) => {
      const nextAttempts = { ...prev.attempts };
      for (const q of sessionQuestions) {
        const ans = session.answers[q.id];
        if (isAnswerProvided(q, ans) && (session.mode === 'test' || !session.submitted[q.id])) {
          const ok = checkAnswer(q, ans);
          const existing = nextAttempts[q.id];
          nextAttempts[q.id] = {
            lastCorrect: ok,
            lastAnswer: ans,
            attempts: (existing?.attempts || 0) + 1,
            updatedAt: Date.now(),
          };
        }
      }
      return { ...prev, attempts: nextAttempts };
    });

    setSession((prev) =>
      prev
        ? {
            ...prev,
            testFinished: true,
            view: 'results',
            updatedAt: Date.now(),
          }
        : null
    );
    setActiveView('results');
    setMobilePaletteOpen(false);
    setCalcOpen(false);
    playGiftUnwrapSound(prefs.soundEnabled);
    triggerFestiveBurst({ kind: 'gift', count: 46, y: 0.25 });
    window.scrollTo(0, 0);
  }, [session, sessionQuestions, prefs.soundEnabled]);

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
        // Note: 'b' bookmarks above, so use 1-4 or A/C/D? Keep 1-4 for options so 'B' stays Bookmark cleanly!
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

  return (
    <div className="app-shell">
      <SnowfallOverlay snowEnabled={prefs.snowEnabled} theme={prefs.theme} />
      <FestiveCornerScene enabled={prefs.snowEnabled} soundEnabled={prefs.soundEnabled} />

      <Header
        view={activeView}
        mode={session?.mode}
        scopeLabel={session?.scopeLabel}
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
      />

      {activeView === 'home' && (
        <ChapterSelect
          chapters={ALL_CHAPTERS}
          questions={ALL_QUESTIONS}
          stats={stats}
          soundEnabled={prefs.soundEnabled}
          savedSession={resumeAvailable ? session : null}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
          onStartQuiz={startQuiz}
          onImportStats={(next) => setStats(next)}
          onResetStats={() => {
            setStats({ attempts: {}, bookmarks: [] });
            setSession(null);
          }}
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
                onChangeAnswer={handleChangeAnswer}
                onSubmitAnswer={handleSubmitAnswer}
                onPrev={handlePrev}
                onNext={handleNext}
                onSkip={handleSkip}
                onToggleBookmark={handleToggleBookmark}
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
          onBackToChapters={() => {
            setSession(null);
            setActiveView('home');
          }}
        />
      )}
    </div>
  );
};

export default App;
