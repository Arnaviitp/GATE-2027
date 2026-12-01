import React, { useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Layers,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
} from 'lucide-react';
import type { Chapter, GlobalStats, Question, QuizMode, QuizSession, RevisionFilter } from '../types';

interface ChapterSelectProps {
  chapters: Chapter[];
  questions: Question[];
  stats: GlobalStats;
  savedSession: QuizSession | null;
  onResumeSession: () => void;
  onDiscardSession: () => void;
  onStartQuiz: (opts: {
    scopeId: string;
    scopeLabel: string;
    questionIds: string[];
    mode: QuizMode;
    revisionFilter?: RevisionFilter;
  }) => void;
}

export const ChapterSelect: React.FC<ChapterSelectProps> = ({
  chapters,
  questions,
  stats,
  savedSession,
  onResumeSession,
  onDiscardSession,
  onStartQuiz,
}) => {
  const [selectedMode, setSelectedMode] = useState<QuizMode>('practice');
  const [revisionFilter, setRevisionFilter] = useState<RevisionFilter>('both');

  const subjectChapters = chapters.filter((c) => c.kind === 'chapter');
  const mockChapters = chapters.filter((c) => c.kind === 'mock');

  const bankQuestions = questions.filter((q) => q.sourceGroup === 'chapter');
  const bookmarkSet = new Set(stats.bookmarks);

  const totalAttempted = Object.keys(stats.attempts).length;
  const totalCorrect = Object.values(stats.attempts).filter((a) => a.lastCorrect).length;
  const totalIncorrect = Object.values(stats.attempts).filter((a) => !a.lastCorrect).length;
  const overallAccuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;

  const filterForRevision = (qs: Question[]): Question[] => {
    if (selectedMode !== 'revision') return qs;
    return qs.filter((q) => {
      const isBm = bookmarkSet.has(q.id);
      const att = stats.attempts[q.id];
      const isInc = att ? !att.lastCorrect : false;
      if (revisionFilter === 'bookmarked') return isBm;
      if (revisionFilter === 'incorrect') return isInc;
      return isBm || isInc;
    });
  };

  const launchScope = (scopeId: string, scopeLabel: string, pool: Question[]) => {
    const filtered = filterForRevision(pool);
    if (filtered.length === 0) return;
    onStartQuiz({
      scopeId,
      scopeLabel,
      questionIds: filtered.map((q) => q.id),
      mode: selectedMode,
      revisionFilter: selectedMode === 'revision' ? revisionFilter : undefined,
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
    const revCount = filterForRevision(pool).length;
    return { attempted, correct, incorrect, bookmarked, revCount };
  };

  const allBankStats = getPoolStats(bankQuestions);
  const allPdfStats = getPoolStats(questions);

  return (
    <main className="container home-page">
      {/* Resume Session Banner */}
      {savedSession && (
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
              <Play size={16} /> Continue Quiz
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={onDiscardSession}
              title="Discard saved active session"
            >
              <Trash2 size={16} /> Discard
            </button>
          </div>
        </section>
      )}

      {/* Overall Dashboard Stats */}
      <section className="stats-strip" aria-label="Overall Progress">
        <div className="stat-tile">
          <span className="stat-value">{questions.length}</span>
          <span className="stat-label">PDF Questions</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value">{totalAttempted}</span>
          <span className="stat-label">Attempted</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value text-success">{overallAccuracy}%</span>
          <span className="stat-label">Accuracy</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value text-warning">{stats.bookmarks.length}</span>
          <span className="stat-label">Bookmarked</span>
        </div>
        <div className="stat-tile">
          <span className="stat-value text-danger">{totalIncorrect}</span>
          <span className="stat-label">Needs Revision</span>
        </div>
      </section>

      {/* Mode Selection */}
      <section className="mode-section" aria-label="Quiz Mode">
        <div className="section-heading">
          <h2>1. Choose Quiz Mode</h2>
          <span className="section-hint">Select how answers and PDF solutions behave</span>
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
              <p>Hides answers and solutions until you submit the entire test. Applies GATE negative marking.</p>
            </div>
          </button>

          <button
            type="button"
            className={`mode-card ${selectedMode === 'revision' ? 'selected' : ''}`}
            onClick={() => setSelectedMode('revision')}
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
            {allPdfStats.revCount === 0 && (
              <span className="rf-empty-hint">
                No matching questions yet &mdash; bookmark or attempt some questions in Practice/Test mode first!
              </span>
            )}
          </div>
        )}
      </section>

      {/* All Chapters Quick Launch */}
      <section className="chapters-section" aria-label="All Chapters Options">
        <div className="section-heading">
          <h2>2. Quick Launch &mdash; Combined Question Sets</h2>
          <span className="section-hint">Source: GATE_CSE_2027_High_Probability_Question_Bank.pdf</span>
        </div>

        <div className="featured-grid">
          <div className="featured-card featured-bank">
            <div className="fc-top">
              <div className="fc-icon">
                <Layers size={22} />
              </div>
              <div className="fc-counts">
                <span className="count-pill">{bankQuestions.length} Questions</span>
                <span className="count-pill">{bankQuestions.reduce((s, q) => s + q.marks, 0)} Marks</span>
              </div>
            </div>
            <h3>All Subject Chapters (Part 2)</h3>
            <p>
              Practice all 12 core GATE CSE syllabus chapters sequentially from Engineering Mathematics through General Aptitude.
            </p>
            <div className="fc-footer">
              <span className="fc-meta">
                Attempted {allBankStats.attempted}/{bankQuestions.length} &bull; Bookmarked {allBankStats.bookmarked}
              </span>
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedMode === 'revision' && allBankStats.revCount === 0}
                onClick={() =>
                  launchScope('all_chapters', 'All Chapters (Part 2 Question Bank)', bankQuestions)
                }
              >
                <Play size={15} />
                {selectedMode === 'revision'
                  ? `Revise (${allBankStats.revCount})`
                  : 'Start All Chapters'}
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
                <span className="count-pill">{questions.reduce((s, q) => s + q.marks, 0)} Marks</span>
              </div>
            </div>
            <h3>Complete PDF Bank (Chapters + 3 Mocks)</h3>
            <p>
              Every single extracted question from the entire 583-page PDF &mdash; all 300 subject questions plus 195 mock test questions.
            </p>
            <div className="fc-footer">
              <span className="fc-meta">
                Attempted {allPdfStats.attempted}/{questions.length} &bull; Bookmarked {allPdfStats.bookmarked}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={selectedMode === 'revision' && allPdfStats.revCount === 0}
                onClick={() =>
                  launchScope('all_pdf', 'Complete PDF Bank (All 495 Questions)', questions)
                }
              >
                <Play size={15} />
                {selectedMode === 'revision'
                  ? `Revise (${allPdfStats.revCount})`
                  : 'Start All 495'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Subject Chapters Grid */}
      <section className="chapters-section" aria-label="Subject Chapters">
        <div className="section-heading">
          <h2>3. Subject-Wise Chapters (12 Chapters &bull; 300 Questions)</h2>
          <span className="section-hint">Part 2 Question Bank &amp; Part 5 Detailed Solutions</span>
        </div>

        <div className="chapter-grid">
          {subjectChapters.map((ch) => {
            const chQs = questions.filter((q) => q.chapterId === ch.id);
            const st = getPoolStats(chQs);
            const pct = chQs.length > 0 ? Math.round((st.attempted / chQs.length) * 100) : 0;
            const disabled = selectedMode === 'revision' && st.revCount === 0;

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
                      ? `Revise (${st.revCount})`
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
          <h2>4. Full-Length Predicted Mock Tests (Part 7 &bull; 3 Papers)</h2>
          <span className="section-hint">Official 65-Question, 100-Mark GATE CSE Pattern</span>
        </div>

        <div className="mock-grid">
          {mockChapters.map((ch) => {
            const chQs = questions.filter((q) => q.chapterId === ch.id);
            const st = getPoolStats(chQs);
            const pct = chQs.length > 0 ? Math.round((st.attempted / chQs.length) * 100) : 0;
            const disabled = selectedMode === 'revision' && st.revCount === 0;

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
                    onClick={() => launchScope(ch.id, ch.name, chQs)}
                  >
                    <Play size={14} />
                    {selectedMode === 'revision'
                      ? `Revise (${st.revCount})`
                      : selectedMode === 'test'
                      ? 'Take Mock Test'
                      : 'Practice Mock Test'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
};
