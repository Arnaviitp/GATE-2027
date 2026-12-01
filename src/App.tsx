import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock, LayoutGrid, Trophy } from 'lucide-react';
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
import { playCorrectSound, playIncorrectSound } from './utils/sound';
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

const ALL_CHAPTERS = chaptersData as unknown as Chapter[];
const ALL_QUESTIONS = questionsData as unknown as Question[];

function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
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

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', prefs.theme);
    savePreferences(prefs);
  }, [prefs]);

  // Persist stats
  useEffect(() => {
    saveGlobalStats(stats);
  }, [stats]);

  // Persist active session
  useEffect(() => {
    saveSession(session);
  }, [session]);

  // Quiz elapsed timer
  useEffect(() => {
    if (activeView !== 'quiz' || !session || session.testFinished) return;
    const timer = window.setInterval(() => {
      setSession((prev) => {
        if (!prev || prev.view !== 'quiz' || prev.testFinished) return prev;
        return { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeView, session?.id, session?.testFinished]);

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

  const startQuiz = useCallback(
    ({
      scopeId,
      scopeLabel,
      questionIds,
      mode,
      revisionFilter,
    }: {
      scopeId: string;
      scopeLabel: string;
      questionIds: string[];
      mode: QuizMode;
      revisionFilter?: RevisionFilter;
    }) => {
      if (questionIds.length === 0) return;
      const newSession: QuizSession = {
        id: `${Date.now()}`,
        mode,
        revisionFilter,
        scopeId,
        scopeLabel,
        questionIds,
        currentIndex: 0,
        answers: {},
        submitted: {},
        skipped: {},
        testFinished: false,
        elapsedSeconds: 0,
        view: 'quiz',
        updatedAt: Date.now(),
      };
      setSession(newSession);
      setActiveView('quiz');
      setMobilePaletteOpen(false);
      window.scrollTo(0, 0);
    },
    []
  );

  const handleGoHome = useCallback(() => {
    setSession((prev) => (prev ? { ...prev, view: 'home', updatedAt: Date.now() } : null));
    setActiveView('home');
    setMobilePaletteOpen(false);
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
    if (correct) playCorrectSound(prefs.soundEnabled);
    else playIncorrectSound(prefs.soundEnabled);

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
  }, [session, currentQuestion, prefs.soundEnabled]);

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
    // Record all answered items into global stats (especially important for Test Mode)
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [session, sessionQuestions]);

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

  return (
    <div className="app-shell">
      <Header
        view={activeView}
        mode={session?.mode}
        scopeLabel={session?.scopeLabel}
        theme={prefs.theme}
        soundEnabled={prefs.soundEnabled}
        onToggleTheme={toggleTheme}
        onToggleSound={toggleSound}
        onGoHome={handleGoHome}
      />

      {activeView === 'home' && (
        <ChapterSelect
          chapters={ALL_CHAPTERS}
          questions={ALL_QUESTIONS}
          stats={stats}
          savedSession={resumeAvailable ? session : null}
          onResumeSession={handleResumeSession}
          onDiscardSession={handleDiscardSession}
          onStartQuiz={startQuiz}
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
                {session.mode !== 'test' || session.testFinished ? (
                  <span className="hud-chip hud-score">
                    <Trophy size={14} /> Score: {formatMarksValue(quizHud.score)} / {quizHud.maxScore}
                  </span>
                ) : (
                  <span className="hud-chip hud-test-note">Answers hidden until submission</span>
                )}
                <span className="hud-chip">
                  <Clock size={14} /> {formatClock(session.elapsedSeconds)}
                </span>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost show-mobile-only"
                  onClick={() => setMobilePaletteOpen(true)}
                >
                  <LayoutGrid size={15} /> Grid
                </button>
              </div>
            </div>

            <div className="progress-track" role="progressbar" aria-valuenow={quizHud.progressPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="progress-fill" style={{ width: `${quizHud.progressPct}%` }} />
            </div>
          </div>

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
