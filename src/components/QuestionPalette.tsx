import React from 'react';
import { Bookmark, CheckCircle2, Flag, X, XCircle } from 'lucide-react';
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
  bookmarks: Set<string>;
  onJumpTo: (index: number) => void;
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
  bookmarks,
  onJumpTo,
  onFinishQuiz,
  mobileOpen,
  onCloseMobile,
}) => {
  const revealFeedback = mode !== 'test' || testFinished;

  let answeredCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let skippedCount = 0;
  let bookmarkedCount = 0;

  for (const q of questions) {
    const hasAns = isAnswerProvided(q, answers[q.id]);
    const isSub = !!submitted[q.id];
    if (bookmarks.has(q.id)) bookmarkedCount++;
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
            <i className="dot dot-bookmark" /> Saved ({bookmarkedCount})
          </span>
        </div>

        <div className="palette-grid">
          {questions.map((q, idx) => {
            const isCurrent = idx === currentIndex;
            const isSub = !!submitted[q.id];
            const hasAns = isAnswerProvided(q, answers[q.id]);
            const isSkipped = !!skipped[q.id] && !hasAns && !isSub;
            const isBookmarked = bookmarks.has(q.id);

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
                className={`palette-btn ${statusCls} ${isCurrent ? 'is-current' : ''}`}
                onClick={() => {
                  onJumpTo(idx);
                  onCloseMobile();
                }}
                title={`${q.id} (${q.type}, ${q.marks}M)`}
              >
                <span>{idx + 1}</span>
                {isBookmarked && <Bookmark size={10} className="palette-bm-icon" fill="currentColor" />}
              </button>
            );
          })}
        </div>

        <div className="palette-footer">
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
