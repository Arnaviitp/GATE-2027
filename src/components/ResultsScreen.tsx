import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileSearch,
  History,
  RotateCcw,
  SkipForward,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import type { Question, QuizMode, UserAnswer } from '../types';
import {
  checkAnswer,
  formatMarksValue,
  getQuestionEarnedMarks,
  isAnswerProvided,
} from '../utils/grading';
import { MathHtml, SvgDiagram } from './MathHtml';
import { SolutionPanel } from './SolutionPanel';

interface ResultsScreenProps {
  scopeLabel: string;
  mode: QuizMode;
  questions: Question[];
  answers: Record<string, UserAnswer>;
  skipped: Record<string, boolean>;
  bookmarks: Set<string>;
  elapsedSeconds: number;
  onRetryIncorrect: (ids: string[]) => void;
  onRetryBookmarked: (ids: string[]) => void;
  onRestartAll: () => void;
  onOpenAttemptReview?: () => void;
  onOpenAttempts?: () => void;
  onBackToChapters: () => void;
}

type ReviewFilter = 'all' | 'incorrect' | 'correct' | 'skipped' | 'bookmarked';

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export const ResultsScreen: React.FC<ResultsScreenProps> = ({
  scopeLabel,
  mode,
  questions,
  answers,
  skipped,
  bookmarks,
  elapsedSeconds,
  onRetryIncorrect,
  onRetryBookmarked,
  onRestartAll,
  onOpenAttemptReview,
  onOpenAttempts,
  onBackToChapters,
}) => {
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedCard, setCopiedCard] = useState(false);

  const summary = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let incorrect = 0;
    let skippedCount = 0;
    let bookmarkedCount = 0;
    let maxMarks = 0;
    let earnedMarks = 0;
    let positiveMarks = 0;
    let negativeMarks = 0;
    const incorrectIds: string[] = [];
    const bookmarkedIds: string[] = [];

    const bySubject: Record<
      string,
      { total: number; attempted: number; correct: number; incorrect: number; marks: number; maxMarks: number }
    > = {};

    for (const q of questions) {
      maxMarks += q.marks;
      const subj = q.subject || q.chapterName;
      if (!bySubject[subj]) {
        bySubject[subj] = { total: 0, attempted: 0, correct: 0, incorrect: 0, marks: 0, maxMarks: 0 };
      }
      bySubject[subj].total++;
      bySubject[subj].maxMarks += q.marks;

      const ans = answers[q.id];
      const hasAns = isAnswerProvided(q, ans);
      const isBm = bookmarks.has(q.id);
      if (isBm) {
        bookmarkedCount++;
        bookmarkedIds.push(q.id);
      }

      if (hasAns) {
        attempted++;
        bySubject[subj].attempted++;
        const ok = checkAnswer(q, ans);
        const pts = getQuestionEarnedMarks(q, ans);
        earnedMarks += pts;
        if (pts > 0) positiveMarks += pts;
        else if (pts < 0) negativeMarks += Math.abs(pts);
        bySubject[subj].marks += pts;
        if (ok) {
          correct++;
          bySubject[subj].correct++;
        } else {
          incorrect++;
          bySubject[subj].incorrect++;
          incorrectIds.push(q.id);
        }
      } else if (skipped[q.id]) {
        skippedCount++;
      } else {
        skippedCount++;
      }
    }

    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const scorePct = maxMarks > 0 ? Math.round((earnedMarks / maxMarks) * 100) : 0;

    return {
      attempted,
      correct,
      incorrect,
      skippedCount,
      bookmarkedCount,
      maxMarks,
      earnedMarks,
      positiveMarks,
      negativeMarks,
      accuracy,
      scorePct,
      incorrectIds,
      bookmarkedIds,
      bySubject,
    };
  }, [questions, answers, skipped, bookmarks]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const hasAns = isAnswerProvided(q, answers[q.id]);
      const ok = hasAns && checkAnswer(q, answers[q.id]);
      if (reviewFilter === 'correct') return hasAns && ok;
      if (reviewFilter === 'incorrect') return hasAns && !ok;
      if (reviewFilter === 'skipped') return !hasAns;
      if (reviewFilter === 'bookmarked') return bookmarks.has(q.id);
      return true;
    });
  }, [questions, answers, bookmarks, reviewFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllVisible = () => {
    const next: Record<string, boolean> = {};
    filteredQuestions.forEach((q) => {
      next[q.id] = true;
    });
    setExpandedIds(next);
  };

  const subjectRows = Object.entries(summary.bySubject);

  const holidayCheer =
    summary.scorePct >= 75
      ? 'North Pole Champion — Blazing like Rudolph!'
      : summary.scorePct >= 45
      ? 'Sleigh Star — Great Holiday Momentum!'
      : 'Cozy Elf Practice — Review the solutions to level up!';

  const handleCopyScorecard = async () => {
    const text = [
      `GATE CSE 2027 — Holiday Study Scorecard`,
      `Set: ${scopeLabel}`,
      `Score: ${formatMarksValue(summary.earnedMarks)} / ${summary.maxMarks} (${summary.scorePct}%)`,
      `Accuracy: ${summary.accuracy}% (${summary.correct} correct, ${summary.incorrect} incorrect, ${summary.skippedCount} skipped)`,
      `Time: ${formatDuration(elapsedSeconds)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCard(true);
      window.setTimeout(() => setCopiedCard(false), 2400);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <main className="container results-page fade-in">
      <section className="results-hero results-hero-festive">
        <div className="results-hero-left">
          <div className="results-kicker">
            <Sparkles size={15} />
            <span>{mode === 'test' ? 'Holiday Test Completed' : 'Holiday Session Summary'}</span>
          </div>
          <h1>{scopeLabel}</h1>
          <div className="results-cheer-line">{holidayCheer}</div>
          <p className="results-sub">
            Total Questions: {questions.length} &bull; Max Marks: {summary.maxMarks} &bull;{' '}
            <Clock size={14} style={{ verticalAlign: '-2px' }} /> {formatDuration(elapsedSeconds)}
          </p>
        </div>

        <div className="score-ring-card">
          <div className="score-big">
            {formatMarksValue(summary.earnedMarks)} <span>/ {summary.maxMarks}</span>
          </div>
          <div className="score-caption">
            Net GATE Score ({summary.scorePct}%)
          </div>
          {summary.negativeMarks > 0 && (
            <div className="score-breakdown-mini">
              +{formatMarksValue(summary.positiveMarks)} earned &bull; &minus;{formatMarksValue(summary.negativeMarks)} negative
            </div>
          )}
        </div>
      </section>

      <section className="results-metrics-grid" aria-label="Score Breakdown">
        <div className="metric-card">
          <Target size={20} className="text-primary" />
          <div className="metric-val">{summary.accuracy}%</div>
          <div className="metric-lbl">Accuracy</div>
        </div>
        <div className="metric-card">
          <CheckCircle2 size={20} className="text-success" />
          <div className="metric-val text-success">{summary.correct}</div>
          <div className="metric-lbl">Correct</div>
        </div>
        <div className="metric-card">
          <XCircle size={20} className="text-danger" />
          <div className="metric-val text-danger">{summary.incorrect}</div>
          <div className="metric-lbl">Incorrect</div>
        </div>
        <div className="metric-card">
          <SkipForward size={20} className="text-warning" />
          <div className="metric-val">{summary.skippedCount}</div>
          <div className="metric-lbl">Skipped / Unanswered</div>
        </div>
        <div className="metric-card">
          <Bookmark size={20} className="text-warning" />
          <div className="metric-val">{summary.bookmarkedCount}</div>
          <div className="metric-lbl">Bookmarked</div>
        </div>
        <div className="metric-card">
          <Award size={20} className="text-primary" />
          <div className="metric-val">
            {summary.attempted}/{questions.length}
          </div>
          <div className="metric-lbl">Attempted</div>
        </div>
      </section>

      <section className="results-actions">
        {summary.incorrectIds.length > 0 && (
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => onRetryIncorrect(summary.incorrectIds)}
          >
            <RotateCcw size={16} /> Retry Incorrect Questions ({summary.incorrectIds.length})
          </button>
        )}
        {summary.bookmarkedIds.length > 0 && (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onRetryBookmarked(summary.bookmarkedIds)}
          >
            <Bookmark size={16} /> Practice Bookmarked ({summary.bookmarkedIds.length})
          </button>
        )}
        <button type="button" className="btn btn-secondary" onClick={onRestartAll}>
          <RotateCcw size={16} /> Retake This Quiz
        </button>
        <button type="button" className="btn btn-secondary" onClick={handleCopyScorecard}>
          {copiedCard ? <Check size={16} className="text-success" /> : <Copy size={16} />}
          {copiedCard ? 'Scorecard Copied!' : 'Copy Festive Scorecard'}
        </button>
        {onOpenAttemptReview && (
          <button type="button" className="btn btn-secondary" onClick={onOpenAttemptReview}>
            <FileSearch size={16} /> View Attempt &amp; Solutions
          </button>
        )}
        {onOpenAttempts && (
          <button type="button" className="btn btn-secondary" onClick={onOpenAttempts}>
            <History size={16} /> My Attempts
          </button>
        )}
        <button type="button" className="btn btn-primary" onClick={onBackToChapters}>
          <ArrowLeft size={16} /> Back to Chapters
        </button>
      </section>

      {subjectRows.length > 1 && (
        <section className="breakdown-card">
          <h3>Subject Breakdown</h3>
          <div className="table-scroll">
            <table className="breakdown-table">
              <thead>
                <tr>
                  <th>Subject / Chapter</th>
                  <th>Questions</th>
                  <th>Attempted</th>
                  <th>Correct</th>
                  <th>Incorrect</th>
                  <th>Score</th>
                </tr>
              </thead>
              <tbody>
                {subjectRows.map(([subj, d]) => (
                  <tr key={subj}>
                    <td><strong>{subj}</strong></td>
                    <td>{d.total}</td>
                    <td>{d.attempted}</td>
                    <td className="text-success">{d.correct}</td>
                    <td className="text-danger">{d.incorrect}</td>
                    <td>
                      <strong>{formatMarksValue(d.marks)}</strong> / {d.maxMarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="review-list-section" aria-label="Question Review">
        <div className="review-header">
          <div>
            <h2>Answer Key &amp; Detailed PDF Solutions Review</h2>
            <span className="section-hint">
              Inspect every question, compare your selection, and study the PDF solution
            </span>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={expandAllVisible}>
            Expand All Visible
          </button>
        </div>

        <div className="rf-pills" style={{ marginBottom: '1rem' }}>
          <button
            type="button"
            className={`pill-btn ${reviewFilter === 'all' ? 'active' : ''}`}
            onClick={() => setReviewFilter('all')}
          >
            All ({questions.length})
          </button>
          <button
            type="button"
            className={`pill-btn ${reviewFilter === 'incorrect' ? 'active' : ''}`}
            onClick={() => setReviewFilter('incorrect')}
          >
            Incorrect ({summary.incorrect})
          </button>
          <button
            type="button"
            className={`pill-btn ${reviewFilter === 'correct' ? 'active' : ''}`}
            onClick={() => setReviewFilter('correct')}
          >
            Correct ({summary.correct})
          </button>
          <button
            type="button"
            className={`pill-btn ${reviewFilter === 'skipped' ? 'active' : ''}`}
            onClick={() => setReviewFilter('skipped')}
          >
            Skipped ({summary.skippedCount})
          </button>
          <button
            type="button"
            className={`pill-btn ${reviewFilter === 'bookmarked' ? 'active' : ''}`}
            onClick={() => setReviewFilter('bookmarked')}
          >
            Bookmarked ({summary.bookmarkedCount})
          </button>
        </div>

        <div className="review-items">
          {filteredQuestions.map((q) => {
            const ans = answers[q.id];
            const hasAns = isAnswerProvided(q, ans);
            const ok = hasAns && checkAnswer(q, ans);
            const expanded = !!expandedIds[q.id];

            return (
              <div key={q.id} className="review-item-card">
                <button
                  type="button"
                  className="review-item-head"
                  onClick={() => toggleExpand(q.id)}
                  aria-expanded={expanded}
                >
                  <div className="ri-left">
                    <span
                      className={`status-tag ${
                        ok ? 'tag-correct' : hasAns ? 'tag-incorrect' : 'tag-skipped'
                      }`}
                    >
                      {ok ? 'Correct' : hasAns ? 'Incorrect' : 'Skipped'}
                    </span>
                    <span className="badge badge-id">{q.id}</span>
                    <span className="ri-topic">{q.topic || q.chapterName}</span>
                  </div>
                  <div className="ri-right">
                    <span className="badge badge-type">{q.type}</span>
                    <span className="badge badge-marks">{q.marks}M</span>
                    {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </div>
                </button>

                {expanded && (
                  <div className="review-item-body">
                    <div className="q-stem">
                      <MathHtml html={q.stemHtml} />
                    </div>
                    {q.diagramSvg && <SvgDiagram svg={q.diagramSvg} />}
                    {q.options && (
                      <div className="review-opts-mini">
                        {(['A', 'B', 'C', 'D'] as const).map((k) => (
                          <div key={k} className="review-opt-row">
                            <strong>({k})</strong> <MathHtml html={q.options![k]} inline />
                          </div>
                        ))}
                      </div>
                    )}
                    <SolutionPanel question={q} userAnswer={ans} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
