import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Lightbulb,
  XCircle,
  Zap,
} from 'lucide-react';
import type { Question, UserAnswer } from '../types';
import {
  checkAnswer,
  formatCorrectAnswer,
  formatMarksValue,
  formatUserAnswer,
  getQuestionEarnedMarks,
  isAnswerProvided,
} from '../utils/grading';
import { MathHtml } from './MathHtml';

interface SolutionPanelProps {
  question: Question;
  userAnswer: UserAnswer | undefined;
}

export const SolutionPanel: React.FC<SolutionPanelProps> = ({ question, userAnswer }) => {
  const [showMeta, setShowMeta] = useState(false);

  const provided = isAnswerProvided(question, userAnswer);
  const isCorrect = provided && checkAnswer(question, userAnswer);
  const earned = getQuestionEarnedMarks(question, userAnswer);
  const sol = question.solution;
  const correctStr = formatCorrectAnswer(question);
  const userStr = formatUserAnswer(question, userAnswer);

  const hasSolution =
    sol &&
    (sol.conceptual_explanation ||
      (sol.step_by_step && sol.step_by_step.length > 0) ||
      sol.why_correct);

  const oaEntries = sol?.options_analysis ? Object.entries(sol.options_analysis) : [];

  return (
    <section className="solution-card fade-in" aria-label="Answer Feedback and Solution">
      <div className={`feedback-banner ${isCorrect ? 'is-correct' : provided ? 'is-incorrect' : 'is-unanswered'}`}>
        <div className="feedback-left">
          {isCorrect ? (
            <CheckCircle2 size={24} className="feedback-icon" />
          ) : (
            <XCircle size={24} className="feedback-icon" />
          )}
          <div>
            <div className="feedback-title">
              {isCorrect ? 'Correct!' : provided ? 'Incorrect' : 'Not Attempted'}
              <span className="feedback-marks">
                ({earned > 0 ? `+${formatMarksValue(earned)}` : formatMarksValue(earned)} / {question.marks}{' '}
                {question.marks === 1 ? 'mark' : 'marks'})
              </span>
            </div>
            <div className="feedback-answers">
              <span>
                Your answer: <strong>{userStr}</strong>
              </span>
              <span className="sep">&bull;</span>
              <span>
                Correct answer: <strong className="ans-highlight">{correctStr}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="feedback-right">
          {question.solutionPage && (
            <span className="pdf-page-chip" title={`Source: ${question.pdfSource}`}>
              <FileText size={13} /> PDF Sol p.{question.solutionPage}
            </span>
          )}
          {sol?.ideal_time_min && (
            <span className="pdf-page-chip">
              <Clock size={13} /> Ideal: {sol.ideal_time_min} min
            </span>
          )}
        </div>
      </div>

      {!hasSolution ? (
        <div className="missing-sol-notice">
          <AlertTriangle size={18} />
          <span>No detailed solution was found in the PDF for this question.</span>
        </div>
      ) : (
        <div className="solution-body">
          <div className="sol-header-row">
            <h4>
              <BookOpen size={17} /> Detailed PDF Solution
            </h4>
          </div>

          {(sol.concept_tested || sol.prerequisite) && (
            <div className="sol-grid-2">
              {sol.concept_tested && (
                <div className="sol-info-box">
                  <div className="sol-box-label">Concept Tested</div>
                  <MathHtml html={sol.concept_tested} />
                </div>
              )}
              {sol.prerequisite && (
                <div className="sol-info-box">
                  <div className="sol-box-label">Prerequisites</div>
                  <MathHtml html={sol.prerequisite} />
                </div>
              )}
            </div>
          )}

          {sol.conceptual_explanation && (
            <div className="sol-section">
              <div className="sol-label">Conceptual Explanation</div>
              <MathHtml html={sol.conceptual_explanation} />
            </div>
          )}

          {sol.formula_or_theorem && (
            <div className="sol-callout sol-formula">
              <div className="sol-callout-title">Key Formula / Theorem / Rule</div>
              <MathHtml html={sol.formula_or_theorem} />
            </div>
          )}

          {sol.step_by_step && sol.step_by_step.length > 0 && (
            <div className="sol-section">
              <div className="sol-label">Step-by-Step Solution</div>
              <ol className="sol-steps-list">
                {sol.step_by_step.map((step, idx) => (
                  <li key={idx}>
                    <MathHtml html={step} />
                  </li>
                ))}
              </ol>
            </div>
          )}

          {sol.calculation_process && (
            <div className="sol-section">
              <div className="sol-label">Calculation Process</div>
              <MathHtml html={sol.calculation_process} />
            </div>
          )}

          {sol.why_correct && (
            <div className="sol-section">
              <div className="sol-label">Why Answer Is Correct</div>
              <MathHtml html={sol.why_correct} />
            </div>
          )}

          {oaEntries.length > 0 && (
            <div className="sol-section">
              <div className="sol-label">Option-by-Option / Boundary Analysis</div>
              <ul className="sol-options-analysis">
                {oaEntries.map(([key, text]) => (
                  <li key={key}>
                    <strong className="oa-key">
                      {['A', 'B', 'C', 'D'].includes(key) ? `Option (${key})` : key}:
                    </strong>{' '}
                    <MathHtml html={text} inline />
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="sol-grid-2">
            {sol.common_mistakes && (
              <div className="sol-callout sol-trap">
                <div className="sol-callout-title">
                  <AlertTriangle size={15} /> Common Mistakes &amp; Traps
                </div>
                <MathHtml html={sol.common_mistakes} />
              </div>
            )}
            {sol.exam_shortcut && (
              <div className="sol-callout sol-tip">
                <div className="sol-callout-title">
                  <Zap size={15} /> Exam-Time Shortcut
                </div>
                <MathHtml html={sol.exam_shortcut} />
              </div>
            )}
          </div>

          <div className="pyq-meta-wrap">
            <button
              type="button"
              className="btn-link"
              onClick={() => setShowMeta((v) => !v)}
            >
              <Lightbulb size={14} />
              <span>PYQ References &amp; Selection Rationale</span>
              {showMeta ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {showMeta && (
              <div className="pyq-meta-box">
                {question.pyqReferences?.length > 0 && (
                  <p>
                    <strong>PYQ References:</strong> {question.pyqReferences.join('; ')}
                  </p>
                )}
                {question.selectionReason && (
                  <p>
                    <strong>Selection Rationale:</strong>{' '}
                    <MathHtml html={question.selectionReason} inline />
                  </p>
                )}
                {question.patternSimilarity && (
                  <p>
                    <strong>Pattern Similarity:</strong>{' '}
                    <MathHtml html={question.patternSimilarity} inline />
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
