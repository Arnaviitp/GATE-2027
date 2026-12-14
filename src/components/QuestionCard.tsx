import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eraser,
  FileText,
  Flag,
  LayoutGrid,
  SkipForward,
  XCircle,
} from 'lucide-react';
import type { Question, QuizMode, UserAnswer } from '../types';
import {
  checkAnswer,
  formatCorrectAnswer,
  formatMarksValue,
  getQuestionEarnedMarks,
  isAnswerProvided,
} from '../utils/grading';
import { MathHtml, SvgDiagram } from './MathHtml';

interface QuestionCardProps {
  question: Question;
  index: number;
  total: number;
  mode: QuizMode;
  testFinished: boolean;
  answer: UserAnswer | undefined;
  isSubmitted: boolean;
  isBookmarked: boolean;
  isMarkedForReview?: boolean;
  onChangeAnswer: (ans: UserAnswer | undefined) => void;
  onSubmitAnswer: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSkip: () => void;
  onToggleBookmark: () => void;
  onToggleMarkForReview?: () => void;
  onFinishQuiz: () => void;
  onOpenPalette: () => void;
}

const OPTION_KEYS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  index,
  total,
  mode,
  testFinished,
  answer,
  isSubmitted,
  isBookmarked,
  isMarkedForReview = false,
  onChangeAnswer,
  onSubmitAnswer,
  onPrev,
  onNext,
  onSkip,
  onToggleBookmark,
  onToggleMarkForReview,
  onFinishQuiz,
  onOpenPalette,
}) => {
  const natInputRef = useRef<HTMLInputElement | null>(null);
  const revealFeedback = (mode !== 'test' && isSubmitted) || testFinished;
  const locked = revealFeedback;
  const hasAns = isAnswerProvided(question, answer);
  const isCorrect = revealFeedback && checkAnswer(question, answer);

  useEffect(() => {
    if (question.type === 'NAT' && !locked && natInputRef.current) {
      // keep focus accessible without jarring scroll on mobile
    }
  }, [question.id, question.type, locked]);

  const handleMcqSelect = (key: 'A' | 'B' | 'C' | 'D') => {
    if (locked) return;
    onChangeAnswer(key);
  };

  const handleMsqToggle = (key: 'A' | 'B' | 'C' | 'D') => {
    if (locked) return;
    const current = Array.isArray(answer) ? answer : [];
    if (current.includes(key)) {
      const next = current.filter((k) => k !== key);
      onChangeAnswer(next.length > 0 ? next : undefined);
    } else {
      onChangeAnswer([...current, key].sort());
    }
  };

  const handleNatKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !locked && hasAns) {
      if (mode === 'test') {
        if (index < total - 1) onNext();
      } else {
        onSubmitAnswer();
      }
    }
  };

  const isOptionSelected = (key: string) => {
    if (question.type === 'MCQ') return answer === key;
    if (question.type === 'MSQ') return Array.isArray(answer) && answer.includes(key);
    return false;
  };

  const isOptionCorrect = (key: string) => {
    if (question.type === 'MCQ') return String(question.correctAnswer).toUpperCase() === key;
    if (question.type === 'MSQ' && Array.isArray(question.correctAnswer)) {
      return question.correctAnswer.map((x) => String(x).toUpperCase()).includes(key);
    }
    return false;
  };

  const diffClass = `diff-${question.difficulty.toLowerCase()}`;

  return (
    <article className="question-card fade-in" aria-label={`Question ${index + 1}`}>
      <div className="q-card-top">
        <div className="q-badges">
          <span className="badge badge-id">{question.id}</span>
          <span className="badge badge-type">{question.type}</span>
          <span className="badge badge-marks">
            {question.marks} {question.marks === 1 ? 'Mark' : 'Marks'}
          </span>
          <span className={`badge badge-diff ${diffClass}`}>{question.difficulty}</span>
          {question.predictionConfidence && (
            <span className="badge badge-conf">{question.predictionConfidence}</span>
          )}
          {question.questionPage && (
            <span className="badge badge-pdf" title={`Extracted from ${question.pdfSource}`}>
              <FileText size={12} /> PDF p.{question.questionPage}
            </span>
          )}
          {question.needsReview && (
            <span className="badge badge-review" title={question.reviewNote || 'Flagged for review'}>
              <AlertCircle size={12} /> Flagged for Review
            </span>
          )}
        </div>

        <div className="q-top-actions">
          {!testFinished && onToggleMarkForReview && (
            <button
              type="button"
              className={`btn btn-sm btn-review-mark ${isMarkedForReview ? 'active' : ''}`}
              onClick={onToggleMarkForReview}
              aria-pressed={isMarkedForReview}
              title={
                isMarkedForReview
                  ? 'Remove Mark for Review (Shortcut: M)'
                  : 'Mark this question for later review (Shortcut: M)'
              }
            >
              <Flag size={15} fill={isMarkedForReview ? 'currentColor' : 'none'} />
              <span>{isMarkedForReview ? 'Marked for Review' : 'Mark for Review'}</span>
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm btn-bookmark ${isBookmarked ? 'active' : ''}`}
            onClick={onToggleBookmark}
            aria-pressed={isBookmarked}
            title={isBookmarked ? 'Remove Bookmark' : 'Bookmark Question'}
          >
            <Bookmark size={15} fill={isBookmarked ? 'currentColor' : 'none'} />
            <span>{isBookmarked ? 'Saved' : 'Bookmark'}</span>
          </button>

          <button
            type="button"
            className="btn btn-sm btn-ghost show-mobile-only"
            onClick={onOpenPalette}
            title="Open Question Grid"
          >
            <LayoutGrid size={15} />
            <span>{index + 1}/{total}</span>
          </button>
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

      {question.needsReview && question.reviewNote && (
        <div className="review-banner">
          <AlertCircle size={16} />
          <span>{question.reviewNote}</span>
        </div>
      )}

      <div className="q-stem">
        <MathHtml html={question.stemHtml} />
      </div>

      {question.diagramSvg && <SvgDiagram svg={question.diagramSvg} />}

      {question.type === 'MSQ' && (
        <div className="q-type-hint">
          Multiple Select Question (MSQ): Select <strong>all</strong> correct options. Full marks only for exact set; zero negative marking.
        </div>
      )}
      {question.type === 'MCQ' && (
        <div className="q-type-hint">
          Multiple Choice Question (MCQ): Select one option. Negative marking: &minus;{question.marks === 1 ? '1/3' : '2/3'}.
        </div>
      )}

      {question.type !== 'NAT' && question.options ? (
        <div className="options-list" role={question.type === 'MCQ' ? 'radiogroup' : 'group'}>
          {OPTION_KEYS.map((key) => {
            const selected = isOptionSelected(key);
            const rightOpt = isOptionCorrect(key);

            let stateClass = '';
            if (revealFeedback) {
              if (rightOpt) stateClass = 'opt-correct';
              else if (selected && !rightOpt) stateClass = 'opt-incorrect';
            } else if (selected) {
              stateClass = 'opt-selected';
            }

            return (
              <button
                key={key}
                type="button"
                className={`option-btn ${stateClass}`}
                disabled={locked}
                onClick={() => (question.type === 'MCQ' ? handleMcqSelect(key) : handleMsqToggle(key))}
                aria-pressed={selected}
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

                {revealFeedback && rightOpt && (
                  <CheckCircle2 size={18} className="opt-status-icon text-success" />
                )}
                {revealFeedback && selected && !rightOpt && (
                  <XCircle size={18} className="opt-status-icon text-danger" />
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="nat-box">
          <label htmlFor={`nat-${question.id}`} className="nat-label">
            Numerical Answer Type (NAT) &mdash; Enter your numeric value (no negative marking):
          </label>
          <div className="nat-input-row">
            <input
              ref={natInputRef}
              id={`nat-${question.id}`}
              type="text"
              inputMode="decimal"
              className={`nat-input ${
                revealFeedback ? (isCorrect ? 'nat-correct' : 'nat-incorrect') : ''
              }`}
              placeholder="e.g. 42 or 0.75 or -12.5"
              value={typeof answer === 'string' ? answer : ''}
              disabled={locked}
              onChange={(e) => {
                const val = e.target.value;
                onChangeAnswer(val === '' ? undefined : val);
              }}
              onKeyDown={handleNatKeyDown}
            />
            {!locked && hasAns && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onChangeAnswer(undefined)}
                title="Clear input"
              >
                <Eraser size={15} /> Clear
              </button>
            )}
          </div>
          {revealFeedback && (
            <div className="nat-reveal">
              Accepted Answer: <strong>{formatCorrectAnswer(question)}</strong>
            </div>
          )}
        </div>
      )}

      {revealFeedback && (
        <div
          className={`feedback-banner fade-in ${
            !hasAns ? 'is-unattempted' : isCorrect ? 'is-correct' : 'is-incorrect'
          }`}
        >
          {!hasAns ? (
            <>
              <AlertCircle size={17} />
              <span>
                Unattempted &bull; Correct answer: <strong>{formatCorrectAnswer(question)}</strong>
              </span>
            </>
          ) : isCorrect ? (
            <>
              <CheckCircle2 size={17} />
              <span>
                Jingle all the way! Spot on:{' '}
                <strong>+{formatMarksValue(getQuestionEarnedMarks(question, answer))}</strong>{' '}
                {question.marks === 1 ? 'Mark' : 'Marks'}
              </span>
            </>
          ) : (
            <>
              <XCircle size={17} />
              <span>
                Incorrect (
                <strong>{formatMarksValue(getQuestionEarnedMarks(question, answer))}</strong> Marks)
                &bull; Correct: <strong>{formatCorrectAnswer(question)}</strong>
              </span>
            </>
          )}
        </div>
      )}

      <div className="q-action-bar">
        <div className="q-action-left">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onPrev}
            disabled={index === 0}
          >
            <ChevronLeft size={16} /> Previous
          </button>

          {!locked && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onSkip}
              title="Skip this question and move to next"
            >
              <SkipForward size={16} /> Skip
            </button>
          )}

          {!locked && hasAns && (
            <button
              type="button"
              className="btn btn-ghost hide-xs"
              onClick={() => onChangeAnswer(undefined)}
              title="Clear selected response"
            >
              <Eraser size={15} /> Clear
            </button>
          )}
        </div>

        <div className="q-action-right">
          {mode !== 'test' && !isSubmitted && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!hasAns}
              onClick={onSubmitAnswer}
            >
              <CheckCircle2 size={16} /> Submit Answer
            </button>
          )}

          {index < total - 1 ? (
            <button
              type="button"
              className={`btn ${mode === 'test' || isSubmitted ? 'btn-primary' : 'btn-secondary'}`}
              onClick={onNext}
            >
              {mode === 'test' && !testFinished && hasAns ? 'Save & Next' : 'Next'}
              <ChevronRight size={16} />
            </button>
          ) : (
            <button type="button" className="btn btn-success" onClick={onFinishQuiz}>
              <Flag size={16} /> {mode === 'test' && !testFinished ? 'Submit Test' : 'View Results'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
