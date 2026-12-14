import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Flag,
  LayoutGrid,
  List,
  Lock,
  Target,
  X,
  XCircle,
} from 'lucide-react';
import type { AttemptRecord, Question, UserAnswer } from '../types';
import {
  calculateAttemptSummary,
  checkAnswer,
  formatCorrectAnswer,
  formatMarksValue,
  formatUserAnswer,
  getQuestionEarnedMarks,
  isAnswerProvided,
} from '../utils/grading';
import { MathHtml, SvgDiagram } from './MathHtml';
import { SolutionPanel } from './SolutionPanel';

interface AttemptReviewPageProps {
  attempt: AttemptRecord;
  questionMap: Record<string, Question>;
  onBackToAttempts: () => void;
}

type ReviewFilter = 'all' | 'correct' | 'incorrect' | 'unattempted';
type PaperViewMode = 'single' | 'paper';

const OPTION_KEYS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m ${s.toString().padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export const AttemptReviewPage: React.FC<AttemptReviewPageProps> = ({
  attempt,
  questionMap,
  onBackToAttempts,
}) => {
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [sectionTab, setSectionTab] = useState<'ALL' | 'GA' | 'TECH'>('ALL');
  const [paperMode, setPaperMode] = useState<PaperViewMode>('single');
  const [showSolutionsInPaper, setShowSolutionsInPaper] = useState(true);
  const [activeOriginalIdx, setActiveOriginalIdx] = useState(0);
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);

  const questions = useMemo(() => {
    return attempt.questionIds
      .map((id, paperIdx) => ({
        question: questionMap[id],
        paperNumber: paperIdx + 1,
      }))
      .filter((item): item is { question: Question; paperNumber: number } => Boolean(item.question));
  }, [attempt.questionIds, questionMap]);

  const summary = useMemo(
    () => calculateAttemptSummary(attempt, questionMap),
    [attempt, questionMap]
  );

  const hasMockSections = useMemo(
    () =>
      questions.some((item) => item.question.section === 'GA') &&
      questions.some((item) => item.question.section === 'TECH'),
    [questions]
  );

  const gaCount = useMemo(
    () => questions.filter((item) => item.question.section === 'GA').length,
    [questions]
  );
  const techCount = useMemo(
    () => questions.filter((item) => item.question.section === 'TECH').length,
    [questions]
  );

  const filteredItems = useMemo(() => {
    return questions.filter(({ question }) => {
      if (hasMockSections && sectionTab !== 'ALL' && question.section !== sectionTab) {
        return false;
      }
      const ans = attempt.answers[question.id];
      const provided = isAnswerProvided(question, ans);
      const ok = provided && checkAnswer(question, ans);
      if (filter === 'correct') return provided && ok;
      if (filter === 'incorrect') return provided && !ok;
      if (filter === 'unattempted') return !provided;
      return true;
    });
  }, [questions, attempt.answers, filter, hasMockSections, sectionTab]);

  // Ensure active question index points to a visible question in single view
  const currentItem = useMemo(() => {
    if (filteredItems.length === 0) return null;
    const exact = filteredItems.find((item) => item.paperNumber - 1 === activeOriginalIdx);
    return exact ?? filteredItems[0];
  }, [filteredItems, activeOriginalIdx]);

  const currentFilteredPos = currentItem
    ? filteredItems.findIndex((item) => item.question.id === currentItem.question.id)
    : -1;

  const handlePrev = () => {
    if (currentFilteredPos > 0) {
      setActiveOriginalIdx(filteredItems[currentFilteredPos - 1].paperNumber - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNext = () => {
    if (currentFilteredPos >= 0 && currentFilteredPos < filteredItems.length - 1) {
      setActiveOriginalIdx(filteredItems[currentFilteredPos + 1].paperNumber - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleJumpToPaperIndex = (paperIdx: number, questionId: string) => {
    setActiveOriginalIdx(paperIdx);
    setMobilePaletteOpen(false);
    if (paperMode === 'paper') {
      const el = document.getElementById(`review-q-${questionId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderQuestionReviewBlock = (
    question: Question,
    paperNumber: number,
    includeSolution: boolean
  ) => {
    const ans: UserAnswer | undefined = attempt.answers[question.id];
    const provided = isAnswerProvided(question, ans);
    const isCorrect = provided && checkAnswer(question, ans);
    const earned = getQuestionEarnedMarks(question, ans);
    const wasMarked = !!attempt.markedForReview?.[question.id];

    const resultState = !provided ? 'unattempted' : isCorrect ? 'correct' : 'incorrect';

    const isOptionSelected = (key: string) => {
      if (question.type === 'MCQ') return String(ans || '').toUpperCase() === key;
      if (question.type === 'MSQ') return Array.isArray(ans) && ans.map((x) => String(x).toUpperCase()).includes(key);
      return false;
    };

    const isOptionCorrect = (key: string) => {
      if (question.type === 'MCQ') return String(question.correctAnswer).toUpperCase() === key;
      if (question.type === 'MSQ' && Array.isArray(question.correctAnswer)) {
        return question.correctAnswer.map((x) => String(x).toUpperCase()).includes(key);
      }
      return false;
    };

    const selectedMsqList =
      question.type === 'MSQ' && Array.isArray(ans)
        ? [...ans].map((x) => String(x).toUpperCase()).sort()
        : [];
    const correctMsqList =
      question.type === 'MSQ' && Array.isArray(question.correctAnswer)
        ? [...question.correctAnswer].map((x) => String(x).toUpperCase()).sort()
        : [];

    return (
      <article
        key={question.id}
        id={`review-q-${question.id}`}
        className={`question-card review-detail-card review-state-${resultState} fade-in`}
        aria-label={`Question ${paperNumber}`}
      >
        <div className="q-card-top">
          <div className="q-badges">
            <span className="badge badge-qnum">Q{paperNumber}</span>
            <span className="badge badge-id">{question.id}</span>
            <span className="badge badge-type">{question.type}</span>
            <span className="badge badge-marks">
              {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
            </span>
            <span className={`badge badge-diff diff-${question.difficulty.toLowerCase()}`}>
              {question.difficulty}
            </span>
            {question.questionPage && (
              <span className="badge badge-pdf" title={`Extracted from ${question.pdfSource}`}>
                <FileText size={12} /> PDF p.{question.questionPage}
              </span>
            )}
            {wasMarked && (
              <span className="badge badge-review-flag">
                <Flag size={11} fill="currentColor" /> Marked for Review
              </span>
            )}
          </div>

          <div className="review-result-badges">
            <span
              className={`status-tag ${
                resultState === 'correct'
                  ? 'tag-correct'
                  : resultState === 'incorrect'
                  ? 'tag-incorrect'
                  : 'tag-neutral'
              }`}
            >
              {resultState === 'correct'
                ? 'Correct'
                : resultState === 'incorrect'
                ? 'Incorrect'
                : 'Unattempted'}
            </span>
            <span
              className={`marks-delta-pill ${
                earned > 0 ? 'is-pos' : earned < 0 ? 'is-neg' : 'is-zero'
              }`}
            >
              {earned > 0 ? `+${formatMarksValue(earned)}` : formatMarksValue(earned)} / {question.marks}M
            </span>
          </div>
        </div>

        <div className="q-breadcrumb">
          <strong>{question.chapterName}</strong>
          {question.subChapter && (
            <>
              {' '}
              &rsaquo; <span>{question.subChapter}</span>
            </>
          )}
          {question.topic && (
            <>
              {' '}
              &rsaquo; <em>{question.topic}</em>
            </>
          )}
        </div>

        <div className="q-stem">
          <MathHtml html={question.stemHtml} />
        </div>

        {question.diagramSvg && <SvgDiagram svg={question.diagramSvg} />}

        {/* Answer Comparison Strip */}
        <div className={`answer-compare-strip compare-${resultState}`}>
          <div className="compare-col">
            <span className="compare-lbl">Your Selected Answer</span>
            <strong className="compare-val">
              {provided ? formatUserAnswer(question, ans) : 'Unattempted'}
            </strong>
          </div>
          <div className="compare-col">
            <span className="compare-lbl">Correct Answer</span>
            <strong className="compare-val text-success">{formatCorrectAnswer(question)}</strong>
          </div>
          <div className="compare-col">
            <span className="compare-lbl">Marks Awarded</span>
            <strong
              className={`compare-val ${
                earned > 0 ? 'text-success' : earned < 0 ? 'text-danger' : ''
              }`}
            >
              {earned > 0 ? `+${formatMarksValue(earned)}` : formatMarksValue(earned)} / {question.marks}
            </strong>
          </div>
        </div>

        {/* Options or NAT comparison */}
        {question.type !== 'NAT' && question.options ? (
          <div className="options-list">
            {OPTION_KEYS.map((key) => {
              const selected = isOptionSelected(key);
              const rightOpt = isOptionCorrect(key);

              let stateClass = '';
              if (rightOpt) stateClass = 'opt-correct';
              else if (selected && !rightOpt) stateClass = 'opt-incorrect';

              let tagLabel: string | null = null;
              if (selected && rightOpt) tagLabel = 'Your Answer (Correct)';
              else if (rightOpt && question.type === 'MSQ') tagLabel = 'Correct Option';
              else if (rightOpt) tagLabel = 'Correct Answer';
              else if (selected && !rightOpt) tagLabel = 'Your Selection (Incorrect)';

              return (
                <div
                  key={key}
                  className={`option-btn option-readonly ${stateClass}`}
                  aria-label={`Option ${key}${tagLabel ? ` - ${tagLabel}` : ''}`}
                >
                  <span className="opt-indicator">
                    {question.type === 'MSQ' ? (
                      <span className={`msq-box ${selected ? 'checked' : ''}`}>
                        {selected && <Check size={13} strokeWidth={3} />}
                      </span>
                    ) : (
                      <span className="opt-letter">{key}</span>
                    )}
                  </span>

                  {question.type === 'MSQ' && <span className="opt-letter-inline">({key})</span>}

                  <span className="opt-content">
                    <MathHtml html={question.options![key]} inline />
                  </span>

                  {tagLabel && (
                    <span
                      className={`opt-review-tag ${rightOpt ? 'is-right' : 'is-wrong'}`}
                    >
                      {rightOpt ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                      <span>{tagLabel}</span>
                    </span>
                  )}
                </div>
              );
            })}

            {question.type === 'MSQ' && (
              <div className="msq-compare-note">
                <span>
                  Selected options:{' '}
                  <strong>{selectedMsqList.length > 0 ? selectedMsqList.join(', ') : 'None'}</strong>
                </span>
                <span>&bull;</span>
                <span>
                  All correct options: <strong className="text-success">{correctMsqList.join(', ')}</strong>
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="nat-review-grid">
            <div
              className={`nat-review-box ${
                !provided ? 'is-neutral' : isCorrect ? 'is-correct' : 'is-incorrect'
              }`}
            >
              <span className="nat-review-lbl">Your Submitted Value</span>
              <strong className="nat-review-val">
                {provided ? String(ans) : 'Not Attempted'}
              </strong>
            </div>
            <div className="nat-review-box is-correct">
              <span className="nat-review-lbl">Expected Answer</span>
              <strong className="nat-review-val">{formatCorrectAnswer(question)}</strong>
            </div>
          </div>
        )}

        {includeSolution && <SolutionPanel question={question} userAnswer={ans} />}
      </article>
    );
  };

  return (
    <main className="container review-page fade-in">
      {/* Top Attempt Summary Header */}
      <section className="review-hero-card">
        <div className="review-hero-top">
          <div className="review-hero-nav">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onBackToAttempts}>
              <ArrowLeft size={15} /> Back to My Attempts
            </button>
            <span className="readonly-badge" title="Viewing old attempts never modifies saved answers or scores">
              <Lock size={13} /> Read-Only Attempt Review
            </span>
          </div>

          <div className="review-view-switch">
            <button
              type="button"
              className={`pill-btn pill-sm ${paperMode === 'single' ? 'active' : ''}`}
              onClick={() => setPaperMode('single')}
            >
              <BookOpen size={13} /> Question-by-Question
            </button>
            <button
              type="button"
              className={`pill-btn pill-sm ${paperMode === 'paper' ? 'active' : ''}`}
              onClick={() => setPaperMode('paper')}
            >
              <List size={13} /> Complete Paper ({filteredItems.length})
            </button>
            <button
              type="button"
              className="btn btn-sm btn-ghost show-mobile-only"
              onClick={() => setMobilePaletteOpen(true)}
            >
              <LayoutGrid size={15} /> Questions
            </button>
          </div>
        </div>

        <div className="review-hero-title-wrap">
          <div className="attempt-badges-row">
            <span className="badge badge-id">{attempt.scopeId}</span>
            {attempt.testCode && <span className="badge badge-type">{attempt.testCode}</span>}
            <span className={`mode-pill mode-${attempt.mode}`}>
              {attempt.mode === 'test'
                ? 'Test Mode'
                : attempt.mode === 'practice'
                ? 'Practice Mode'
                : 'Revision Mode'}
            </span>
            {attempt.isLegacyRecovered && (
              <span className="badge badge-recovered">Recovered Previous Progress</span>
            )}
          </div>
          <h1>{attempt.scopeLabel}</h1>
          <p className="review-hero-meta">
            Submitted: <strong>{formatDateTime(attempt.submittedAt ?? attempt.updatedAt)}</strong>{' '}
            &bull; Attempt ID: <code>{attempt.id}</code>
          </p>
        </div>

        <div className="review-summary-strip">
          <div className="rs-stat">
            <Award size={17} className="text-primary" />
            <div>
              <div className="rs-val">
                {summary.score !== null ? formatMarksValue(summary.score) : '0'} / {summary.maxMarks}
              </div>
              <div className="rs-lbl">Total Marks</div>
            </div>
          </div>
          <div className="rs-stat">
            <Target size={17} className="text-primary" />
            <div>
              <div className="rs-val">{summary.accuracy}%</div>
              <div className="rs-lbl">Accuracy</div>
            </div>
          </div>
          <div className="rs-stat">
            <Clock size={17} className="text-primary" />
            <div>
              <div className="rs-val">
                {attempt.timeRecorded === false
                  ? 'Not recorded'
                  : formatDuration(attempt.elapsedSeconds)}
              </div>
              <div className="rs-lbl">Time Spent</div>
            </div>
          </div>
          <div className="rs-stat">
            <CheckCircle2 size={17} className="text-success" />
            <div>
              <div className="rs-val text-success">{summary.correctCount}</div>
              <div className="rs-lbl">Correct</div>
            </div>
          </div>
          <div className="rs-stat">
            <XCircle size={17} className="text-danger" />
            <div>
              <div className="rs-val text-danger">{summary.incorrectCount}</div>
              <div className="rs-lbl">Incorrect</div>
            </div>
          </div>
          <div className="rs-stat">
            <AlertCircle size={17} className="text-muted" />
            <div>
              <div className="rs-val">{summary.unansweredCount}</div>
              <div className="rs-lbl">Unattempted</div>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="review-toolbar">
        <div className="rf-pills" role="group" aria-label="Filter Review Questions">
          <button
            type="button"
            className={`pill-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All ({questions.length})
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'correct' ? 'active' : ''}`}
            onClick={() => setFilter('correct')}
          >
            Correct ({summary.correctCount})
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'incorrect' ? 'active' : ''}`}
            onClick={() => setFilter('incorrect')}
          >
            Incorrect ({summary.incorrectCount})
          </button>
          <button
            type="button"
            className={`pill-btn ${filter === 'unattempted' ? 'active' : ''}`}
            onClick={() => setFilter('unattempted')}
          >
            Unattempted ({summary.unansweredCount})
          </button>
        </div>

        {paperMode === 'paper' && (
          <button
            type="button"
            className={`pill-btn pill-sm ${showSolutionsInPaper ? 'active' : ''}`}
            onClick={() => setShowSolutionsInPaper((v) => !v)}
          >
            {showSolutionsInPaper ? 'Showing Full Solutions' : 'Compare Answers Only (Hide Solutions)'}
          </button>
        )}
      </div>

      {/* Main Content + Navigator Grid */}
      <div className="quiz-layout">
        <div className="quiz-main-col">
          {filteredItems.length === 0 ? (
            <div className="attempts-empty-card">
              <AlertCircle size={26} className="text-muted" />
              <h3>No questions match this filter</h3>
              <p>Try switching to &ldquo;All&rdquo; to inspect the full question paper.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setFilter('all')}>
                Show All Questions
              </button>
            </div>
          ) : paperMode === 'single' && currentItem ? (
            <>
              <div className="review-single-nav-bar">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentFilteredPos <= 0}
                  onClick={handlePrev}
                >
                  <ChevronLeft size={16} /> Previous
                </button>
                <span className="review-pos-label">
                  Question <strong>{currentItem.paperNumber}</strong> of {questions.length}
                  {filter !== 'all' && ` (${currentFilteredPos + 1} of ${filteredItems.length} filtered)`}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={currentFilteredPos >= filteredItems.length - 1}
                  onClick={handleNext}
                >
                  Next <ChevronRight size={16} />
                </button>
              </div>

              {renderQuestionReviewBlock(currentItem.question, currentItem.paperNumber, true)}

              <div className="review-single-nav-bar">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={currentFilteredPos <= 0}
                  onClick={handlePrev}
                >
                  <ChevronLeft size={16} /> Previous Question
                </button>
                <button type="button" className="btn btn-ghost" onClick={onBackToAttempts}>
                  <ArrowLeft size={16} /> Return to My Attempts
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={currentFilteredPos >= filteredItems.length - 1}
                  onClick={handleNext}
                >
                  Next Question <ChevronRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <div className="complete-paper-stack">
              {filteredItems.map(({ question, paperNumber }) =>
                renderQuestionReviewBlock(question, paperNumber, showSolutionsInPaper)
              )}
              <div className="review-single-nav-bar">
                <button type="button" className="btn btn-primary" onClick={onBackToAttempts}>
                  <ArrowLeft size={16} /> Return to My Attempts
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Question-Number Navigation Panel */}
        {mobilePaletteOpen && (
          <div className="palette-backdrop" onClick={() => setMobilePaletteOpen(false)} />
        )}
        <aside
          className={`palette-panel ${mobilePaletteOpen ? 'open' : ''}`}
          aria-label="Review Question Navigator"
        >
          <div className="palette-head">
            <div>
              <h3>Question Navigator</h3>
              <span className="palette-sub">{questions.length} Questions</span>
            </div>
            <button
              type="button"
              className="icon-btn show-mobile-only"
              onClick={() => setMobilePaletteOpen(false)}
              aria-label="Close navigator"
            >
              <X size={18} />
            </button>
          </div>

          {hasMockSections && (
            <div className="palette-sec-tabs" role="tablist" aria-label="Mock Test Sections">
              <button
                type="button"
                className={`sec-tab ${sectionTab === 'ALL' ? 'active' : ''}`}
                onClick={() => setSectionTab('ALL')}
              >
                All ({questions.length})
              </button>
              <button
                type="button"
                className={`sec-tab ${sectionTab === 'GA' ? 'active' : ''}`}
                onClick={() => setSectionTab('GA')}
              >
                GA ({gaCount})
              </button>
              <button
                type="button"
                className={`sec-tab ${sectionTab === 'TECH' ? 'active' : ''}`}
                onClick={() => setSectionTab('TECH')}
              >
                Tech ({techCount})
              </button>
            </div>
          )}

          <div className="palette-legend">
            <span className="legend-item">
              <i className="dot dot-correct" /> Correct ({summary.correctCount})
            </span>
            <span className="legend-item">
              <i className="dot dot-incorrect" /> Incorrect ({summary.incorrectCount})
            </span>
            <span className="legend-item">
              <i className="dot dot-neutral" /> Unattempted ({summary.unansweredCount})
            </span>
          </div>

          <div className="palette-grid">
            {filteredItems.map(({ question, paperNumber }) => {
              const ans = attempt.answers[question.id];
              const provided = isAnswerProvided(question, ans);
              const ok = provided && checkAnswer(question, ans);
              const isReview = !!attempt.markedForReview?.[question.id];
              const isCurrent =
                paperMode === 'single' && currentItem?.question.id === question.id;

              const statusCls = !provided
                ? 'qnum-unvisited'
                : ok
                ? 'qnum-correct'
                : 'qnum-incorrect';

              return (
                <button
                  key={question.id}
                  type="button"
                  className={`palette-btn ${statusCls} ${isReview ? 'is-review' : ''} ${
                    isCurrent ? 'is-current' : ''
                  }`}
                  onClick={() => handleJumpToPaperIndex(paperNumber - 1, question.id)}
                  title={`Q${paperNumber} • ${question.id} (${question.type}, ${question.marks}M)`}
                >
                  <span>{paperNumber}</span>
                  {isReview && (
                    <Flag size={10} className="palette-review-icon" fill="currentColor" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="palette-footer">
            <button
              type="button"
              className="btn btn-secondary btn-full"
              onClick={onBackToAttempts}
            >
              <ArrowLeft size={16} /> Back to My Attempts
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
};
