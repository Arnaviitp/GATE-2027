import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  KeyRound,
  Lightbulb,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  Wand2,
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
import {
  buildOfflineBeginnerGuide,
  generateBeginnerGuide,
  loadSavedAiKey,
  saveAiKey,
  type BeginnerGuide,
} from '../utils/beginnerSimplifier';
import { MathHtml } from './MathHtml';

interface SolutionPanelProps {
  question: Question;
  userAnswer: UserAnswer | undefined;
}

const QUICK_PROMPTS = [
  'Give me a real-world analogy',
  'Explain every symbol & formula simply',
  'Why are the other options wrong?',
];

export const SolutionPanel: React.FC<SolutionPanelProps> = ({ question, userAnswer }) => {
  const [showMeta, setShowMeta] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [guide, setGuide] = useState<BeginnerGuide | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyInput, setKeyInput] = useState(() => loadSavedAiKey());
  const [keyNotice, setKeyNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeQuestionIdRef = useRef(question.id);

  useEffect(() => {
    activeQuestionIdRef.current = question.id;
    abortRef.current?.abort();
    abortRef.current = null;
    setAiOpen(false);
    setAiLoading(false);
    setGuide(null);
    setCustomPrompt('');
    setShowMeta(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [question.id]);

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

  const handleOpenSimplify = async (opts?: {
    preferLiveAi?: boolean;
    customRequest?: string;
    forceRefresh?: boolean;
  }) => {
    abortRef.current?.abort();
    abortRef.current = null;

    setAiOpen(true);
    setGuide((prev) => prev ?? buildOfflineBeginnerGuide(question));

    if (opts?.preferLiveAi === false) {
      setAiLoading(false);
      setGuide(buildOfflineBeginnerGuide(question));
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const reqQuestionId = question.id;
    setAiLoading(true);
    try {
      const result = await generateBeginnerGuide(question, {
        preferLiveAi: true,
        customRequest: opts?.customRequest ?? '',
        forceRefresh: opts?.forceRefresh ?? false,
        signal: controller.signal,
      });
      if (controller.signal.aborted || activeQuestionIdRef.current !== reqQuestionId) {
        return;
      }
      setGuide(result);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setAiLoading(false);
      }
    }
  };

  const handleToggleAi = () => {
    if (aiOpen) {
      setAiOpen(false);
      return;
    }
    if (guide) {
      setAiOpen(true);
      return;
    }
    void handleOpenSimplify({ preferLiveAi: true });
  };

  const handleInstantOffline = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setAiOpen(true);
    setAiLoading(false);
    setGuide(buildOfflineBeginnerGuide(question));
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim() || aiLoading) return;
    void handleOpenSimplify({
      preferLiveAi: true,
      customRequest: customPrompt.trim(),
      forceRefresh: true,
    });
  };

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    saveAiKey(keyInput);
    setKeyNotice(keyInput.trim() ? 'API key saved in browser storage.' : 'API key cleared.');
    window.setTimeout(() => setKeyNotice(null), 2500);
  };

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

            <div className="sol-header-actions">
              <button
                type="button"
                className={`btn btn-sm btn-ai-simplify ${aiOpen ? 'is-active' : ''}`}
                onClick={handleToggleAi}
                title="Simplify this solution into beginner-friendly plain English"
              >
                <Sparkles size={15} />
                <span>{aiOpen ? 'Hide Beginner Guide' : 'Simplify for Beginners (AI)'}</span>
              </button>
            </div>
          </div>

          {aiOpen && (
            <div className="ai-simplify-card fade-in" aria-live="polite">
              <div className="ai-card-head">
                <div className="ai-card-title-group">
                  <Wand2 size={16} className="text-primary" />
                  <strong>Beginner-Friendly Simplified Explanation</strong>
                  {guide && (
                    <span className={`ai-source-badge ${guide.source === 'gemini' ? 'is-live' : 'is-offline'}`}>
                      {guide.source === 'gemini'
                        ? `Gemini AI (${guide.model || 'flash'})`
                        : 'Instant Guide (No API Key)'}
                    </span>
                  )}
                  {aiLoading && (
                    <span className="ai-source-badge is-enhancing">
                      <Loader2 size={12} className="spin-icon" /> Enhancing with AI...
                    </span>
                  )}
                </div>

                <div className="ai-card-controls">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleInstantOffline}
                    title="Use built-in instant plain-English simplifier immediately (works offline, no API needed)"
                  >
                    Instant (No API)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handleOpenSimplify({ preferLiveAi: true, forceRefresh: true })}
                    disabled={aiLoading}
                    title="Re-generate with Gemini AI"
                  >
                    <RefreshCw size={13} className={aiLoading ? 'spin-icon' : ''} /> Retry AI
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost btn-sm ${showKeyBox ? 'is-active' : ''}`}
                    onClick={() => setShowKeyBox((v) => !v)}
                    title="Optional Gemini API Key Settings"
                  >
                    <KeyRound size={13} /> AI Key
                  </button>
                </div>
              </div>

              {showKeyBox && (
                <form className="ai-key-box fade-in" onSubmit={handleSaveKey}>
                  <div className="ai-key-help">
                    Optional: Enter a Google Gemini API key to enable live custom AI explanations locally.
                    Stored only in your browser&apos;s <code>localStorage</code>. Leave blank to use the
                    built-in API-free beginner guide or server proxy.
                  </div>
                  <div className="ai-key-input-row">
                    <input
                      type="password"
                      className="ai-key-input"
                      placeholder="Paste Gemini API key (optional)..."
                      value={keyInput}
                      onChange={(e) => setKeyInput(e.target.value)}
                      autoComplete="off"
                    />
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save Key
                    </button>
                    {keyInput && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setKeyInput('');
                          saveAiKey('');
                          setKeyNotice('API key cleared.');
                          window.setTimeout(() => setKeyNotice(null), 2500);
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {keyNotice && <div className="ai-key-notice">{keyNotice}</div>}
                </form>
              )}

              {guide ? (
                <>
                  {guide.note && <div className="ai-mode-note">{guide.note}</div>}
                  <div className="ai-guide-body">
                    <MathHtml html={guide.html} />
                  </div>

                  <div className="ai-followup-wrap">
                    <div className="ai-quick-chips">
                      {QUICK_PROMPTS.map((qp) => (
                        <button
                          key={qp}
                          type="button"
                          className="ai-chip-btn"
                          onClick={() => {
                            setCustomPrompt(qp);
                            void handleOpenSimplify({
                              preferLiveAi: true,
                              customRequest: qp,
                              forceRefresh: true,
                            });
                          }}
                        >
                          {qp}
                        </button>
                      ))}
                    </div>
                    <form className="ai-followup-row" onSubmit={handleCustomSubmit}>
                      <input
                        type="text"
                        className="ai-followup-input"
                        placeholder="Ask AI to simplify further (e.g. 'explain step 2 like I am new to CS')..."
                        value={customPrompt}
                        onChange={(e) => setCustomPrompt(e.target.value)}
                      />
                      <button
                        type="submit"
                        className="btn btn-primary btn-sm"
                        disabled={!customPrompt.trim() || aiLoading}
                      >
                        <Send size={13} /> Ask
                      </button>
                    </form>
                  </div>
                </>
              ) : aiLoading ? (
                <div className="ai-loading">
                  <Loader2 size={18} className="spin-icon" />
                  <span>Simplifying solution for beginners...</span>
                </div>
              ) : null}
            </div>
          )}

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
                    <MathHtml html={step.replace(/^\s*(?:[-*•]\s+|\d+[.)]\s+)/, '')} />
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
