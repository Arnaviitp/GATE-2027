import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Filter,
  Flame,
  History,
  Layers,
  Play,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  Timer,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import type {
  AttemptRecord,
  Chapter,
  GlobalStats,
  Question,
  QuestionType,
  QuizMode,
  QuizSession,
  RevisionFilter,
} from '../types';
import { FestiveWorkshop } from './FestiveWorkshop';

interface ChapterSelectProps {
  chapters: Chapter[];
  questions: Question[];
  stats: GlobalStats;
  soundEnabled: boolean;
  savedSession: QuizSession | null;
  attempts: AttemptRecord[];
  onResumeSession: () => void;
  onResumeAttempt: (attemptId: string) => void;
  onOpenAttempts: () => void;
  onStartQuiz: (opts: {
    scopeId: string;
    scopeLabel: string;
    questionIds: string[];
    mode: QuizMode;
    revisionFilter?: RevisionFilter;
    durationMinutes?: number | null;
    initialIndex?: number;
  }) => void;
  onImportStats: (next: GlobalStats) => void;
  onResetStats: () => void;
}

const CONF_RANK: Record<string, number> = {
  'Very High': 4,
  High: 3,
  Moderate: 2,
  Exploratory: 1,
};

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const ChapterSelect: React.FC<ChapterSelectProps> = ({
  chapters,
  questions,
  stats,
  soundEnabled,
  savedSession,
  attempts,
  onResumeSession,
  onResumeAttempt,
  onOpenAttempts,
  onStartQuiz,
  onImportStats,
  onResetStats,
}) => {
  const [selectedMode, setSelectedMode] = useState<QuizMode>('practice');
  const [revisionFilter, setRevisionFilter] = useState<RevisionFilter>('both');
  const [typeFilter, setTypeFilter] = useState<'ALL' | QuestionType>('ALL');
  const [diffFilter, setDiffFilter] = useState<'ALL' | 'Easy' | 'Moderate' | 'Difficult'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'UNDONE' | 'ATTEMPTED' | 'CORRECT' | 'INCORRECT' | 'BOOKMARKED'
  >('ALL');
  const [shuffleOrder, setShuffleOrder] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const subjectChapters = chapters.filter((c) => c.kind === 'chapter');
  const mockChapters = chapters.filter((c) => c.kind === 'mock');

  const bankQuestions = useMemo(
    () => questions.filter((q) => q.sourceGroup === 'chapter'),
    [questions]
  );
  const mockQuestionsCount = questions.length - bankQuestions.length;

  // Top 50 matching Part 6 ranking from PDF
  const top50Questions = useMemo(() => {
    return [...bankQuestions]
      .sort((a, b) => {
        const ca = CONF_RANK[a.predictionConfidence] || 0;
        const cb = CONF_RANK[b.predictionConfidence] || 0;
        if (cb !== ca) return cb - ca;
        const pa = a.priorityRankScore ?? 75;
        const pb = b.priorityRankScore ?? 75;
        if (pb !== pa) return pb - pa;
        return b.marks - a.marks;
      })
      .slice(0, 50);
  }, [bankQuestions]);

  const bookmarkSet = useMemo(() => new Set(stats.bookmarks), [stats.bookmarks]);

  const totalAttempted = Object.keys(stats.attempts).length;
  const totalUndone = Math.max(0, questions.length - totalAttempted);
  const totalCorrect = Object.values(stats.attempts).filter((a) => a.lastCorrect).length;
  const totalIncorrect = Object.values(stats.attempts).filter((a) => !a.lastCorrect).length;
  const overallAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  const hasSubFilters = typeFilter !== 'ALL' || diffFilter !== 'ALL' || statusFilter !== 'ALL';

  const applyFilters = (pool: Question[]): Question[] => {
    return pool.filter((q) => {
      if (typeFilter !== 'ALL' && q.type !== typeFilter) return false;
      if (diffFilter !== 'ALL' && q.difficulty !== diffFilter) return false;
      const isBm = bookmarkSet.has(q.id);
      const att = stats.attempts[q.id];
      if (statusFilter === 'UNDONE' && att) return false;
      if (statusFilter === 'ATTEMPTED' && !att) return false;
      if (statusFilter === 'CORRECT' && (!att || !att.lastCorrect)) return false;
      if (statusFilter === 'INCORRECT' && (!att || att.lastCorrect)) return false;
      if (statusFilter === 'BOOKMARKED' && !isBm) return false;
      if (selectedMode === 'revision') {
        const isInc = att ? !att.lastCorrect : false;
        if (revisionFilter === 'bookmarked') return isBm;
        if (revisionFilter === 'incorrect') return isInc;
        return isBm || isInc;
      }
      return true;
    });
  };

  const launchScope = (
    scopeId: string,
    scopeLabel: string,
    pool: Question[],
    durationMinutes?: number | null,
    forceShuffle = false
  ) => {
    const filtered = applyFilters(pool);
    if (filtered.length === 0) return;
    let ids = filtered.map((q) => q.id);
    if (shuffleOrder || forceShuffle) ids = shuffleIds(ids);

    const statusLabelMap: Record<typeof statusFilter, string> = {
      ALL: '',
      UNDONE: 'Undone Only',
      ATTEMPTED: 'Attempted',
      CORRECT: 'Correct',
      INCORRECT: 'Incorrect',
      BOOKMARKED: 'Bookmarked',
    };

    const filterNote = hasSubFilters
      ? ` (${[
          typeFilter !== 'ALL' ? typeFilter : '',
          diffFilter !== 'ALL' ? diffFilter : '',
          statusLabelMap[statusFilter],
        ]
          .filter(Boolean)
          .join(' • ')})`
      : '';

    onStartQuiz({
      scopeId,
      scopeLabel: `${scopeLabel}${filterNote}`,
      questionIds: ids,
      mode: selectedMode,
      revisionFilter: selectedMode === 'revision' ? revisionFilter : undefined,
      durationMinutes: selectedMode === 'test' && !hasSubFilters ? durationMinutes : null,
    });
  };

  const launchQuickSprint = () => {
    const filtered = applyFilters(questions);
    const pool = filtered.length > 0 ? filtered : questions;
    const undonePool = pool.filter((q) => !stats.attempts[q.id]);
    const source = undonePool.length >= 10 ? undonePool : pool;
    const picked = shuffleIds(source.map((q) => q.id)).slice(0, 10);
    if (picked.length === 0) return;
    onStartQuiz({
      scopeId: 'quick_sprint_10',
      scopeLabel: `Quick 10 Mixed Sprint${statusFilter === 'UNDONE' || undonePool.length >= 10 ? ' (Undone)' : ''}`,
      questionIds: picked,
      mode: selectedMode === 'test' ? 'test' : 'practice',
    });
  };

  const getPoolStats = (pool: Question[]) => {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let bookmarked = 0;
    for (const q of pool) {
      if (bookmarkSet.has(q.id)) bookmarked++;
      const att = stats.attempts[q.id];
      if (att) {
        attempted++;
        if (att.lastCorrect) correct++;
        else incorrect++;
      }
    }
    const matchingCount = applyFilters(pool).length;
    return { attempted, correct, incorrect, bookmarked, matchingCount };
  };

  const allBankStats = getPoolStats(bankQuestions);
  const top50Stats = getPoolStats(top50Questions);
  const allPdfStats = getPoolStats(questions);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return questions
      .filter((item) => {
        if (item.id.toLowerCase().includes(q)) return true;
        if (item.topic.toLowerCase().includes(q)) return true;
        if (item.subChapter.toLowerCase().includes(q)) return true;
        if (item.chapterName.toLowerCase().includes(q)) return true;
        if (item.pyqReferences?.some((r) => r.toLowerCase().includes(q))) return true;
        return false;
      })
      .slice(0, 10);
  }, [searchQuery, questions]);

  const jumpToSearchQuestion = (item: Question) => {
    const chapterPool = questions.filter((q) => q.chapterId === item.chapterId);
    const idx = chapterPool.findIndex((q) => q.id === item.id);
    onStartQuiz({
      scopeId: item.chapterId,
      scopeLabel: item.chapterName,
      questionIds: chapterPool.map((q) => q.id),
      mode: selectedMode === 'test' ? 'practice' : selectedMode,
      initialIndex: Math.max(0, idx),
    });
  };

  const handleExportProgress = () => {
    const payload = JSON.stringify(stats, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gate-cse-2027-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice('Progress exported!');
    window.setTimeout(() => setBackupNotice(null), 2500);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && typeof parsed.attempts === 'object' && Array.isArray(parsed.bookmarks)) {
          onImportStats({ attempts: parsed.attempts, bookmarks: parsed.bookmarks });
          setBackupNotice('Progress restored successfully!');
        } else {
          setBackupNotice('Invalid progress backup file.');
        }
      } catch {
        setBackupNotice('Could not read JSON file.');
      }
      window.setTimeout(() => setBackupNotice(null), 3000);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const latestInProgress = useMemo(() => {
    if (savedSession && !savedSession.testFinished) return null;
    return attempts.find((a) => a.status === 'in_progress') || null;
  }, [attempts, savedSession]);

  return (
    <main className="container home-page">
      {/* Resume Session Banner */}
      {savedSession ? (
        <section className="resume-banner fade-in" aria-label="Saved Session">
          <div className="resume-info">
            <div className="resume-badge">Saved Progress Found</div>
            <h3>{savedSession.scopeLabel}</h3>
            <p>
              Mode: <strong>{savedSession.mode.toUpperCase()}</strong> &bull; Question{' '}
              <strong>{savedSession.currentIndex + 1}</strong> of{' '}
              <strong>{savedSession.questionIds.length}</strong> &bull; Answered:{' '}
              <strong>{Object.keys(savedSession.answers).length}</strong>
            </p>
          </div>
          <div className="resume-actions">
            <button type="button" className="btn btn-primary" onClick={onResumeSession}>
              <Play size={16} /> Continue {savedSession.mode === 'test' ? 'Test' : 'Quiz'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onOpenAttempts}>
              <History size={16} /> My Attempts ({attempts.length})
            </button>
          </div>
        </section>
      ) : latestInProgress ? (
        <section className="resume-banner fade-in" aria-label="Unfinished Attempt">
          <div className="resume-info">
            <div className="resume-badge">In-Progress Attempt Saved</div>
            <h3>{latestInProgress.scopeLabel}</h3>
            <p>
              Mode: <strong>{latestInProgress.mode.toUpperCase()}</strong> &bull; Question{' '}
              <strong>{latestInProgress.currentIndex + 1}</strong> of{' '}
              <strong>{latestInProgress.questionIds.length}</strong> &bull; Answered:{' '}
              <strong>{Object.keys(latestInProgress.answers).length}</strong>
            </p>
          </div>
          <div className="resume-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onResumeAttempt(latestInProgress.id)}
            >
              <Play size={16} /> Resume Test
            </button>
            <button type="button" className="btn btn-secondary" onClick={onOpenAttempts}>
              <History size={16} /> My Attempts ({attempts.length})
            </button>
          </div>
        </section>
      ) : attempts.length > 0 ? (
        <section className="resume-banner resume-banner-history fade-in" aria-label="Attempt History">
          <div className="resume-info">
            <div className="resume-badge">Attempt History Ready</div>
            <h3>You have {attempts.length} saved {attempts.length === 1 ? 'attempt' : 'attempts'}</h3>
            <p>
              Revisit your submitted mock tests, inspect selected vs correct answers, and study full solutions.
            </p>
          </div>
          <div className="resume-actions">
            <button type="button" className="btn btn-primary" onClick={onOpenAttempts}>
              <History size={16} /> Open My Attempts
            </button>
          </div>
        </section>
      ) : null}

      {/* Santa's Interactive Study Workshop */}
      <FestiveWorkshop
        questions={questions}
        stats={stats}
        soundEnabled={soundEnabled}
        onLaunchChallenge={({ scopeId, scopeLabel, questionIds, mode }) =>
          onStartQuiz({
            scopeId,
            scopeLabel,
            questionIds,
            mode,
          })
        }
      />

      {/* Overall Dashboard Stats */}
      <section className="stats-strip" aria-label="Overall Progress">
        <button
          type="button"
          className={`stat-tile stat-tile-btn ${statusFilter === 'ALL' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter('ALL')}
          title="Show all questions"
        >
          <span className="stat-value">{questions.length}</span>
          <span className="stat-label">Total Questions</span>
        </button>
        <button
          type="button"
          className={`stat-tile stat-tile-btn ${statusFilter === 'UNDONE' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter((s) => (s === 'UNDONE' ? 'ALL' : 'UNDONE'))}
          title="Filter to only undone (unattempted) questions"
        >
          <span className="stat-value text-primary">{totalUndone}</span>
          <span className="stat-label">Undone</span>
        </button>
        <button
          type="button"
          className={`stat-tile stat-tile-btn ${statusFilter === 'ATTEMPTED' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter((s) => (s === 'ATTEMPTED' ? 'ALL' : 'ATTEMPTED'))}
          title="Filter to attempted questions"
        >
          <span className="stat-value">{totalAttempted}</span>
          <span className="stat-label">Attempted ({overallAccuracy}%)</span>
        </button>
        <button
          type="button"
          className={`stat-tile stat-tile-btn ${statusFilter === 'BOOKMARKED' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter((s) => (s === 'BOOKMARKED' ? 'ALL' : 'BOOKMARKED'))}
          title="Filter to bookmarked questions"
        >
          <span className="stat-value text-warning">{stats.bookmarks.length}</span>
          <span className="stat-label">Bookmarked</span>
        </button>
        <button
          type="button"
          className={`stat-tile stat-tile-btn ${statusFilter === 'INCORRECT' ? 'is-active' : ''}`}
          onClick={() => setStatusFilter((s) => (s === 'INCORRECT' ? 'ALL' : 'INCORRECT'))}
          title="Filter to incorrect questions needing revision"
        >
          <span className="stat-value text-danger">{totalIncorrect}</span>
          <span className="stat-label">Needs Revision</span>
        </button>
      </section>

      {/* Quick Search */}
      <section className="search-section" aria-label="Quick Question Search">
        <div className="search-bar-wrap">
          <Search size={17} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search questions by ID (e.g. EM001, OS-15, M3-Q63), topic, or PYQ..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {searchQuery.trim() && (
          <div className="search-results-panel fade-in">
            {searchMatches.length === 0 ? (
              <div className="search-empty">No questions matched &ldquo;{searchQuery}&rdquo;.</div>
            ) : (
              searchMatches.map((item) => {
                const att = stats.attempts[item.id];
                const isBm = bookmarkSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="search-result-item"
                    onClick={() => jumpToSearchQuestion(item)}
                  >
                    <div className="sr-left">
                      <span className="badge badge-id">{item.id}</span>
                      <span className="badge badge-type">{item.type}</span>
                      {att ? (
                        <span
                          className={`sr-status-pill ${att.lastCorrect ? 'is-done' : 'is-wrong'}`}
                        >
                          {att.lastCorrect ? 'Correct' : 'Incorrect'}
                        </span>
                      ) : (
                        <span className="sr-status-pill is-undone">Undone</span>
                      )}
                      {isBm && <Bookmark size={13} className="text-warning" fill="currentColor" />}
                      <span className="sr-topic">{item.topic}</span>
                      <span className="sr-chapter">
                        {item.chapterName}
                        {item.questionPage ? ` • PDF p.${item.questionPage}` : ''}
                      </span>
                    </div>
                    <span className="sr-go">Open &rarr;</span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Mode Selection */}
      <section className="mode-section" aria-label="Quiz Mode">
        <div className="section-heading">
          <h2>1. Choose Quiz Mode &amp; Filters</h2>
          <span className="section-hint">Select how answers, timer, and PDF solutions behave</span>
        </div>

        <div className="mode-grid">
          <button
            type="button"
            className={`mode-card ${selectedMode === 'practice' ? 'selected' : ''}`}
            onClick={() => setSelectedMode('practice')}
          >
            <div className="mode-icon mode-icon-practice">
              <Sparkles size={20} />
            </div>
            <div className="mode-text">
              <div className="mode-name">Practice Mode</div>
              <p>Immediate Correct/Incorrect feedback and full PDF solution after each answer.</p>
            </div>
          </button>

          <button
            type="button"
            className={`mode-card ${selectedMode === 'test' ? 'selected' : ''}`}
            onClick={() => setSelectedMode('test')}
          >
            <div className="mode-icon mode-icon-test">
              <Timer size={20} />
            </div>
            <div className="mode-text">
              <div className="mode-name">Test Mode</div>
              <p>Hides answers until submission, uses 180-min countdown on Mock Tests, and applies GATE negative marking.</p>
            </div>
          </button>

          <button
            type="button"
            className={`mode-card ${selectedMode === 'revision' ? 'selected' : ''}`}
            onClick={() => {
              setSelectedMode('revision');
              if (statusFilter === 'UNDONE') setStatusFilter('ALL');
            }}
          >
            <div className="mode-icon mode-icon-revision">
              <RotateCcw size={20} />
            </div>
            <div className="mode-text">
              <div className="mode-name">Revision Mode</div>
              <p>Targeted drill of your bookmarked and previously incorrect questions with solutions.</p>
            </div>
          </button>
        </div>

        {selectedMode === 'revision' && (
          <div className="revision-filter-bar fade-in">
            <span className="rf-label">Revision Focus:</span>
            <div className="rf-pills">
              <button
                type="button"
                className={`pill-btn ${revisionFilter === 'both' ? 'active' : ''}`}
                onClick={() => setRevisionFilter('both')}
              >
                Bookmarked &amp; Incorrect
              </button>
              <button
                type="button"
                className={`pill-btn ${revisionFilter === 'bookmarked' ? 'active' : ''}`}
                onClick={() => setRevisionFilter('bookmarked')}
              >
                <Bookmark size={13} /> Bookmarked Only ({stats.bookmarks.length})
              </button>
              <button
                type="button"
                className={`pill-btn ${revisionFilter === 'incorrect' ? 'active' : ''}`}
                onClick={() => setRevisionFilter('incorrect')}
              >
                <AlertCircle size={13} /> Incorrect Only ({totalIncorrect})
              </button>
            </div>
            {allPdfStats.matchingCount === 0 && (
              <span className="rf-empty-hint">
                No matching questions yet &mdash; bookmark or attempt some questions first!
              </span>
            )}
          </div>
        )}

        {/* Optional Status / Type / Difficulty / Shuffle Strip */}
        <div className="filter-strip">
          <div className="filter-group">
            <label htmlFor="status-filter-select" className="fg-label">
              <Filter size={13} style={{ verticalAlign: '-2px', marginRight: 3 }} />
              Status:
            </label>
            <select
              id="status-filter-select"
              className={`status-select ${statusFilter !== 'ALL' ? 'is-filtered' : ''}`}
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as typeof statusFilter;
                setStatusFilter(next);
                if (next === 'UNDONE' && selectedMode === 'revision') setSelectedMode('practice');
              }}
            >
              <option value="ALL">All questions ({questions.length})</option>
              <option value="UNDONE">Unattempted / Undone ({totalUndone})</option>
              <option value="ATTEMPTED">Attempted ({totalAttempted})</option>
              <option value="CORRECT">Correct ({totalCorrect})</option>
              <option value="INCORRECT">Incorrect ({totalIncorrect})</option>
              <option value="BOOKMARKED">Bookmarked ({stats.bookmarks.length})</option>
            </select>

            <button
              type="button"
              className={`pill-btn pill-sm ${statusFilter === 'UNDONE' ? 'active' : ''}`}
              onClick={() => {
                setStatusFilter((s) => {
                  const next = s === 'UNDONE' ? 'ALL' : 'UNDONE';
                  if (next === 'UNDONE' && selectedMode === 'revision') setSelectedMode('practice');
                  return next;
                });
              }}
              title="Quick toggle to show only undone questions"
            >
              Undone Only ({totalUndone})
            </button>
          </div>

          <div className="filter-group">
            <span className="fg-label">Type:</span>
            {(['ALL', 'MCQ', 'MSQ', 'NAT'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`pill-btn pill-sm ${typeFilter === t ? 'active' : ''}`}
                onClick={() => setTypeFilter(t)}
              >
                {t === 'ALL' ? 'All' : t}
              </button>
            ))}
          </div>

          <div className="filter-group">
            <span className="fg-label">Difficulty:</span>
            {(['ALL', 'Easy', 'Moderate', 'Difficult'] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={`pill-btn pill-sm ${diffFilter === d ? 'active' : ''}`}
                onClick={() => setDiffFilter(d)}
              >
                {d === 'ALL' ? 'All' : d}
              </button>
            ))}
          </div>

          <div className="filter-group">
            <button
              type="button"
              className={`pill-btn pill-sm ${shuffleOrder ? 'active' : ''}`}
              onClick={() => setShuffleOrder((s) => !s)}
              title="Randomize question order on start"
            >
              <Shuffle size={13} /> Shuffle
            </button>

            <button
              type="button"
              className="pill-btn pill-sm pill-sprint"
              onClick={launchQuickSprint}
              title="Start a fast 10-question randomly mixed sprint (prioritizes undone)"
            >
              <Zap size={13} /> Quick 10 Sprint
            </button>

            {hasSubFilters && (
              <button
                type="button"
                className="pill-btn pill-sm"
                onClick={() => {
                  setTypeFilter('ALL');
                  setDiffFilter('ALL');
                  setStatusFilter('ALL');
                }}
                title="Reset all filters"
              >
                <X size={13} /> Clear
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Combined & High-Yield Sets */}
      <section className="chapters-section" aria-label="Quick Launch Sets">
        <div className="section-heading">
          <h2>2. Quick Launch &mdash; High-Yield &amp; Combined Sets</h2>
          <span className="section-hint">Merged &amp; deduplicated from both GATE CSE 2027 PDFs</span>
        </div>

        <div className="featured-grid-3">
          <div className="featured-card featured-top50">
            <div className="fc-top">
              <div className="fc-icon fc-icon-hot">
                <Flame size={22} />
              </div>
              <div className="fc-counts">
                <span className="count-pill">{top50Questions.length} Questions</span>
                <span className="count-pill">Part 6</span>
              </div>
            </div>
            <h3>Top 50 Priority Questions</h3>
            <p>
              Highest-yield predicted problems ranked across all 12 subjects by recurrence, syllabus weight, and AIR &le; 200 leverage.
            </p>
            <div className="fc-footer">
              <span className="fc-meta">
                Attempted {top50Stats.attempted}/50 &bull; Correct {top50Stats.correct}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={top50Stats.matchingCount === 0}
                onClick={() =>
                  launchScope('top_50', 'Top 50 Priority Questions (Part 6)', top50Questions)
                }
              >
                <Play size={14} /> Start ({top50Stats.matchingCount})
              </button>
            </div>
          </div>

          <div className="featured-card featured-bank">
            <div className="fc-top">
              <div className="fc-icon">
                <Layers size={22} />
              </div>
              <div className="fc-counts">
                <span className="count-pill">{bankQuestions.length} Questions</span>
                <span className="count-pill count-pill-mix">
                  <Shuffle size={11} /> Mixed
                </span>
              </div>
            </div>
            <h3>All Subject Chapters (Part 2)</h3>
            <p>
              Randomly mixed across all 12 core GATE CSE syllabus chapters from Engineering Mathematics through General Aptitude.
            </p>
            <div className="fc-footer">
              <span className="fc-meta">
                Attempted {allBankStats.attempted}/{bankQuestions.length} &bull; Saved {allBankStats.bookmarked}
              </span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={allBankStats.matchingCount === 0}
                onClick={() =>
                  launchScope(
                    'all_chapters',
                    'All Chapters (Randomly Mixed)',
                    bankQuestions,
                    null,
                    true
                  )
                }
              >
                <Play size={14} /> Start ({allBankStats.matchingCount})
              </button>
            </div>
          </div>

          <div className="featured-card featured-all">
            <div className="fc-top">
              <div className="fc-icon">
                <FileSpreadsheet size={22} />
              </div>
              <div className="fc-counts">
                <span className="count-pill">{questions.length} Questions</span>
                <span className="count-pill count-pill-mix">
                  <Shuffle size={11} /> Mixed
                </span>
              </div>
            </div>
            <h3>Complete Question Bank ({questions.length} Qs)</h3>
            <p>
              Randomly mixed across all {questions.length} deduplicated questions &mdash; {bankQuestions.length} subject questions plus {mockQuestionsCount} mock test questions.
            </p>
            <div className="fc-footer">
              <span className="fc-meta">
                Attempted {allPdfStats.attempted}/{questions.length} &bull; Saved {allPdfStats.bookmarked}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={allPdfStats.matchingCount === 0}
                onClick={() =>
                  launchScope(
                    'all_pdf',
                    `Complete Question Bank (Mixed ${questions.length} Qs)`,
                    questions,
                    null,
                    true
                  )
                }
              >
                <Play size={14} /> Start ({allPdfStats.matchingCount})
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Subject Chapters Grid */}
      <section className="chapters-section" aria-label="Subject Chapters">
        <div className="section-heading">
          <h2>3. Subject-Wise Chapters ({subjectChapters.length} Chapters &bull; {bankQuestions.length} Questions)</h2>
          <span className="section-hint">Unique questions merged from both PDF banks with beginner AI simplifier</span>
        </div>

        <div className="chapter-grid">
          {subjectChapters.map((ch) => {
            const chQs = questions.filter((q) => q.chapterId === ch.id);
            const st = getPoolStats(chQs);
            const pct = chQs.length > 0 ? Math.round((st.attempted / chQs.length) * 100) : 0;
            const disabled = st.matchingCount === 0;

            return (
              <div
                key={ch.id}
                className={`chapter-card ${disabled ? 'is-muted' : ''}`}
                style={{ '--ch-accent': ch.color } as React.CSSProperties}
              >
                <div className="ch-accent-bar" />
                <div className="ch-body">
                  <div className="ch-top">
                    <span className="ch-code">
                      {ch.sectionNumber} &bull; {ch.shortCode}
                    </span>
                    <span className="ch-count-badge">{ch.questionCount} Qs</span>
                  </div>

                  <h3 className="ch-title">{ch.name}</h3>
                  <div className="ch-marks-line">{ch.totalMarks} Total Marks</div>

                  <div className="ch-progress-wrap">
                    <div className="ch-progress-track">
                      <div className="ch-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="ch-progress-stats">
                      <span>
                        <CheckCircle2 size={12} className="text-success" /> {st.correct}/{ch.questionCount}
                      </span>
                      {st.bookmarked > 0 && (
                        <span>
                          <Bookmark size={12} className="text-warning" /> {st.bookmarked}
                        </span>
                      )}
                      <span>{pct}% done</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm btn-full ch-start-btn"
                    disabled={disabled}
                    onClick={() => launchScope(ch.id, ch.name, chQs)}
                  >
                    <Play size={14} />
                    {selectedMode === 'revision'
                      ? `Revise (${st.matchingCount})`
                      : hasSubFilters
                      ? `Start (${st.matchingCount})`
                      : selectedMode === 'test'
                      ? 'Test Chapter'
                      : st.attempted > 0
                      ? 'Practice Chapter'
                      : 'Start Chapter'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mock Tests Section */}
      <section className="chapters-section" aria-label="Full-Length Predicted Mock Tests">
        <div className="section-heading">
          <h2>4. Full-Length Predicted Mock Tests ({mockChapters.length} Papers)</h2>
          <span className="section-hint">Official 65-Question, 100-Mark, 180-Min GATE CSE Pattern</span>
        </div>

        <div className="mock-grid">
          {mockChapters.map((ch) => {
            const chQs = questions.filter((q) => q.chapterId === ch.id);
            const st = getPoolStats(chQs);
            const pct = chQs.length > 0 ? Math.round((st.attempted / chQs.length) * 100) : 0;
            const disabled = st.matchingCount === 0;

            return (
              <div
                key={ch.id}
                className={`chapter-card ${disabled ? 'is-muted' : ''}`}
                style={{ '--ch-accent': ch.color } as React.CSSProperties}
              >
                <div className="ch-accent-bar" />
                <div className="ch-body">
                  <div className="ch-top">
                    <span className="ch-code">Part {ch.sectionNumber}</span>
                    <span className="ch-count-badge">
                      {ch.questionCount} Qs &bull; {ch.totalMarks}M
                    </span>
                  </div>
                  <h3 className="ch-title">{ch.name}</h3>
                  <p className="mock-desc">{ch.description}</p>

                  <div className="ch-progress-wrap">
                    <div className="ch-progress-track">
                      <div className="ch-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="ch-progress-stats">
                      <span>
                        <ClipboardCheck size={12} /> {st.attempted}/{ch.questionCount} attempted
                      </span>
                      <span>Correct: {st.correct}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary btn-sm btn-full ch-start-btn"
                    disabled={disabled}
                    onClick={() => launchScope(ch.id, ch.name, chQs, ch.durationMinutes ?? 180)}
                  >
                    <Play size={14} />
                    {selectedMode === 'revision'
                      ? `Revise (${st.matchingCount})`
                      : hasSubFilters
                      ? `Start (${st.matchingCount})`
                      : selectedMode === 'test'
                      ? 'Take Timed Mock (180m)'
                      : 'Practice Mock Test'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Progress Backup & Reset Footer */}
      <footer className="home-footer">
        <div className="hf-left">
          <span>All progress &amp; bookmarks are saved automatically in your browser.</span>
          {backupNotice && <span className="backup-toast">{backupNotice}</span>}
        </div>
        <div className="hf-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={handleExportProgress}>
            <Download size={14} /> Export Backup
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Restore Backup
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={handleImportFile}
          />
          {!confirmReset ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={totalAttempted === 0 && stats.bookmarks.length === 0}
              onClick={() => setConfirmReset(true)}
            >
              <Trash2 size={14} /> Reset Progress
            </button>
          ) : (
            <div className="reset-confirm-group">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  onResetStats();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </footer>
    </main>
  );
};
