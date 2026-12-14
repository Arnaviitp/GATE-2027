import React, { useState } from 'react';
import { Bookmark, CheckCircle2, Flag, SkipForward, X, XCircle } from 'lucide-react';
import type { Question, QuizMode, UserAnswer } from '../types';
import { checkAnswer, isAnswerProvided } from '../utils/grading';

interface QuestionPaletteProps {
  questions: Question[];
  currentIndex: number;
  mode: QuizMode;
  testFinished: boolean;
  answers: Record<string, UserAnswer>;
  submitted: Record<string, boolean>;
  skipped: Record<string, boolean>;
  markedForReview?: Record<string, boolean>;
  bookmarks: Set<string>;
  onJumpTo: (index: number) => void;
  onJumpNextUndone?: () => void;
  onFinishQuiz: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const QuestionPalette: React.FC<QuestionPaletteProps> = ({
  questions,
  currentIndex,
  mode,
  testFinished,
  answers,
  submitted,
  skipped,
  markedForReview = {},
  bookmarks,
  onJumpTo,
  onJumpNextUndone,
  onFinishQuiz,
  mobileOpen,
  onCloseMobile,
}) => {
  const [sectionTab, setSectionTab] = useState<'ALL' | 'GA' | 'TECH'>('ALL');
  const [paletteFilter, setPaletteFilter] = useState<'ALL' | 'UNDONE' | 'REVIEW' | 'SAVED'>('ALL');
  const revealFeedback = mode !== 'test' || testFinished;

  const hasMockSections =
    questions.some((q) => q.section === 'GA') && questions.some((q) => q.section === 'TECH');
  const gaCount = hasMockSections ? questions.filter((q) => q.section === 'GA').length : 0;
  const techCount = hasMockSections ? questions.filter((q) => q.section === 'TECH').length : 0;

  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;
  let reviewCount = 0;
  let bookmarkedCount = 0;

  for (const q of questions) {
    const hasAns = isAnswerProvided(q, answers[q.id]);
    const isSub = !!submitted[q.id];
    if (bookmarks.has(q.id)) bookmarkedCount++;
    if (markedForReview[q.id]) reviewCount++;
    if (skipped[q.id] && !isSub && !hasAns) skippedCount++;
    if (revealFeedback ? isSub : hasAns) {
      answeredCount++;
      if (revealFeedback) {
        if (checkAnswer(q, answers[q.id])) correctCount++;
        else incorrectCount++;
      }
    }
  }

  return (
    <>
      {mobileOpen && <div className="palette-backdrop" onClick={onCloseMobile} />}
      <aside className={`palette-panel ${mobileOpen ? 'open' : ''}`} aria-label="Question Navigation">
        <div className="palette-head">
          <div>
            <h3>Question Navigator</h3>
            <span className="palette-sub">{questions.length} Questions</span>
          </div>
          <button
            type="button"
            className="icon-btn show-mobile-only"
            onClick={onCloseMobile}
            aria-label="Close question navigator"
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
          {revealFeedback ? (
            <>
              <span className="legend-item">
                <i className="dot dot-correct" /> Correct ({correctCount})
              </span>
              <span className="legend-item">
                <i className="dot dot-incorrect" /> Wrong ({incorrectCount})
              </span>
            </>
          ) : (
            <span className="legend-item">
              <i className="dot dot-answered" /> Answered ({answeredCount})
            </span>
          )}
          <span className="legend-item">
            <i className="dot dot-skipped" /> Skipped ({skippedCount})
          </span>
          <span className="legend-item">
            <i className="dot dot-review" /> Review ({reviewCount})
          </span>
          <span className="legend-item">
            <i className="dot dot-bookmark" /> Saved ({bookmarkedCount})
          </span>
        </div>

        <div className="palette-filter-pills palette-filter-pills-4" role="group" aria-label="Filter Navigator">
          <button
            type="button"
            className={`sec-tab ${paletteFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setPaletteFilter('ALL')}
          >
            All ({questions.length})
          </button>
          <button
            type="button"
            className={`sec-tab ${paletteFilter === 'UNDONE' ? 'active' : ''}`}
            onClick={() => setPaletteFilter('UNDONE')}
          >
            Undone ({questions.length - answeredCount})
          </button>
          <button
            type="button"
            className={`sec-tab ${paletteFilter === 'REVIEW' ? 'active' : ''}`}
            onClick={() => setPaletteFilter('REVIEW')}
          >
            Review ({reviewCount})
          </button>
          <button
            type="button"
            className={`sec-tab ${paletteFilter === 'SAVED' ? 'active' : ''}`}
            onClick={() => setPaletteFilter('SAVED')}
          >
            Saved ({bookmarkedCount})
          </button>
        </div>

        <div className="palette-grid">
          {(() => {
            const buttons = questions
              .map((q, idx) => {
                if (hasMockSections && sectionTab !== 'ALL' && q.section !== sectionTab) {
                  return null;
                }
                const isCurrent = idx === currentIndex;
                const isSub = !!submitted[q.id];
                const hasAns = isAnswerProvided(q, answers[q.id]);
                const isDone = revealFeedback ? isSub : hasAns;
                const isSkipped = !!skipped[q.id] && !hasAns && !isSub;
                const isReview = !!markedForReview[q.id];
                const isBookmarked = bookmarks.has(q.id);

                if (paletteFilter === 'UNDONE' && isDone) return null;
                if (paletteFilter === 'REVIEW' && !isReview) return null;
                if (paletteFilter === 'SAVED' && !isBookmarked) return null;

                let statusCls = 'qnum-unvisited';
                if (revealFeedback) {
                  if (isSub) {
                    statusCls = checkAnswer(q, answers[q.id]) ? 'qnum-correct' : 'qnum-incorrect';
                  } else if (isSkipped) {
                    statusCls = 'qnum-skipped';
                  } else if (hasAns) {
                    statusCls = 'qnum-draft';
                  }
                } else {
                  if (hasAns) statusCls = 'qnum-answered';
                  else if (isSkipped) statusCls = 'qnum-skipped';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`palette-btn ${statusCls} ${isReview ? 'is-review' : ''} ${isCurrent ? 'is-current' : ''}`}
                    onClick={() => {
                      onJumpTo(idx);
                      onCloseMobile();
                    }}
                    title={`${q.id} (${q.type}, ${q.marks}M)${isReview ? ' • Marked for Review' : ''}`}
                  >
                    <span>{idx + 1}</span>
                    {isReview && (
                      <Flag size={10} className="palette-review-icon" fill="currentColor" />
                    )}
                    {isBookmarked && (
                      <Bookmark size={10} className="palette-bm-icon" fill="currentColor" />
                    )}
                  </button>
                );
              })
              .filter(Boolean);

            if (buttons.length === 0) {
              return (
                <div className="palette-empty">
                  {paletteFilter === 'UNDONE'
                    ? 'All questions in this section are done!'
                    : paletteFilter === 'REVIEW'
                    ? 'No questions marked for review.'
                    : 'No saved questions in this section.'}
                </div>
              );
            }
            return buttons;
          })()}
        </div>

        <div className="palette-footer">
          {onJumpNextUndone && questions.length - answeredCount > 0 && (
            <button
              type="button"
              className="btn btn-secondary btn-full btn-sm"
              style={{ marginBottom: '0.45rem' }}
              onClick={() => {
                onJumpNextUndone();
                onCloseMobile();
              }}
              title="Jump to next undone question (Shortcut: U)"
            >
              <SkipForward size={14} /> Next Undone ({questions.length - answeredCount})
            </button>
          )}
          <button type="button" className="btn btn-primary btn-full" onClick={onFinishQuiz}>
            {mode === 'test' && !testFinished ? (
              <>
                <Flag size={16} /> Submit Test &amp; View Results
              </>
            ) : (
              <>
                <CheckCircle2 size={16} /> Finish &amp; View Results
              </>
            )}
          </button>
          {revealFeedback && (
            <div className="palette-mini-stat">
              <span>
                <CheckCircle2 size={13} className="text-success" /> {correctCount}
              </span>
              <span>
                <XCircle size={13} className="text-danger" /> {incorrectCount}
              </span>
              <span>Remaining: {questions.length - answeredCount}</span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
