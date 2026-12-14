import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  FileSearch,
  History,
  Play,
  RefreshCw,
  Sparkles,
  Target,
  Timer,
  XCircle,
} from 'lucide-react';
import type { AttemptRecord, Question, SyncState } from '../types';
import { calculateAttemptSummary, formatMarksValue } from '../utils/grading';

interface MyAttemptsPageProps {
  attempts: AttemptRecord[];
  questionMap: Record<string, Question>;
  syncState: SyncState;
  onRetrySync: () => void;
  onResumeAttempt: (attemptId: string) => void;
  onViewAttemptReview: (attemptId: string) => void;
  onBackToChapters: () => void;
}

type AttemptFilter = 'all' | 'mock' | 'in_progress' | 'submitted' | 'practice';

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

function formatDurationHuman(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}h ${m}m ${s.toString().padStart(2, '0')}s`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

export const MyAttemptsPage: React.FC<MyAttemptsPageProps> = ({
  attempts,
  questionMap,
  syncState,
  onRetrySync,
  onResumeAttempt,
  onViewAttemptReview,
  onBackToChapters,
}) => {
  const [filter, setFilter] = useState<AttemptFilter>('all');

  const sortedWithSummaries = useMemo(() => {
    return [...attempts]
      .sort((a, b) => {
        const ta = a.submittedAt ?? a.updatedAt ?? a.startedAt;
        const tb = b.submittedAt ?? b.updatedAt ?? b.startedAt;
        return tb - ta;
      })
      .map((attempt) => ({
        attempt,
        summary: calculateAttemptSummary(attempt, questionMap),
      }));
  }, [attempts, questionMap]);

  const counts = useMemo(() => {
    let mock = 0;
    let inProgress = 0;
    let submitted = 0;
    let practice = 0;
    let accSum = 0;
    let accCount = 0;

    for (const { attempt, summary } of sortedWithSummaries) {
      const isMock = attempt.kind === 'mock' || attempt.scopeId.startsWith('mock_');
      if (isMock) mock++;
      else practice++;
      if (attempt.status === 'in_progress') inProgress++;
      else {
        submitted++;
        if (summary.attemptedCount > 0) {
          accSum += summary.accuracy;
          accCount++;
        }
      }
    }
    return {
      all: sortedWithSummaries.length,
      mock,
      inProgress,
      submitted,
      practice,
      avgAccuracy: accCount > 0 ? Math.round(accSum / accCount) : 0,
    };
  }, [sortedWithSummaries]);

  const filtered = useMemo(() => {
    return sortedWithSummaries.filter(({ attempt }) => {
      const isMock = attempt.kind === 'mock' || attempt.scopeId.startsWith('mock_');
      if (filter === 'mock') return isMock;
      if (filter === 'in_progress') return attempt.status === 'in_progress';
      if (filter === 'submitted') return attempt.status === 'submitted';
      if (filter === 'practice') return !isMock;
      return true;
    });
  }, [sortedWithSummaries, filter]);

  return (
    <main className="container attempts-page fade-in">
      <section className="attempts-hero">
        <div className="attempts-hero-left">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onBackToChapters}>
            <ArrowLeft size={15} /> Back to Chapters
          </button>
          <div className="attempts-title-row">
            <h1>
              <History size={24} className="text-primary" /> My Attempts
            </h1>
            <span className={`sync-pill sync-${syncState.status}`} title={syncState.lastError || undefined}>
              {syncState.status === 'synced' && (
                <>
                  <Cloud size={14} /> Saved &amp; Synced to Database
                </>
              )}
              {syncState.status === 'syncing' && (
                <>
                  <RefreshCw size={14} className="spin-icon" /> Syncing changes...
                </>
              )}
              {syncState.status === 'pending_retry' && (
                <>
                  <CloudOff size={14} /> Saved locally ({syncState.pendingCount} pending sync)
                </>
              )}
              {syncState.status === 'offline' && (
                <>
                  <CloudOff size={14} /> Offline — Saved locally
                </>
              )}
            </span>
            {(syncState.status === 'pending_retry' || syncState.status === 'offline') && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onRetrySync}>
                <RefreshCw size={13} /> Retry Sync
              </button>
            )}
          </div>
          <p className="attempts-sub">
            Resume unfinished mock tests from where you left off, or open any submitted attempt to inspect
            every question, your selected answer, and detailed solutions.
          </p>
        </div>

        <div className="attempts-kpi-row">
          <div className="attempts-kpi">
            <span className="kpi-val">{counts.all}</span>
            <span className="kpi-lbl">Total Attempts</span>
          </div>
          <div className="attempts-kpi">
            <span className="kpi-val text-warning">{counts.inProgress}</span>
            <span className="kpi-lbl">In Progress</span>
          </div>
          <div className="attempts-kpi">
            <span className="kpi-val text-success">{counts.submitted}</span>
            <span className="kpi-lbl">Submitted</span>
          </div>
          <div className="attempts-kpi">
            <span className="kpi-val text-primary">{counts.avgAccuracy}%</span>
            <span className="kpi-lbl">Avg Accuracy</span>
          </div>
        </div>
      </section>

      <div className="attempts-filter-bar" role="tablist" aria-label="Filter Attempts">
        <button
          type="button"
          className={`pill-btn ${filter === 'all' ? 'active' : ''}`}
          onClick={() => setFilter('all')}
        >
          All ({counts.all})
        </button>
        <button
          type="button"
          className={`pill-btn ${filter === 'mock' ? 'active' : ''}`}
          onClick={() => setFilter('mock')}
        >
          Mock Tests ({counts.mock})
        </button>
        <button
          type="button"
          className={`pill-btn ${filter === 'in_progress' ? 'active' : ''}`}
          onClick={() => setFilter('in_progress')}
        >
          In Progress ({counts.inProgress})
        </button>
        <button
          type="button"
          className={`pill-btn ${filter === 'submitted' ? 'active' : ''}`}
          onClick={() => setFilter('submitted')}
        >
          Submitted ({counts.submitted})
        </button>
        <button
          type="button"
          className={`pill-btn ${filter === 'practice' ? 'active' : ''}`}
          onClick={() => setFilter('practice')}
        >
          Chapters &amp; Practice ({counts.practice})
        </button>
      </div>

      {filtered.length === 0 ? (
        <section className="attempts-empty-card">
          <Sparkles size={28} className="text-primary" />
          <h3>No matching attempts yet</h3>
          <p>
            Start a mock test or chapter quiz from the home dashboard. Your answers, review flags, and
            timer will autosave automatically after every interaction.
          </p>
          <button type="button" className="btn btn-primary" onClick={onBackToChapters}>
            Browse Mock Tests &amp; Chapters
          </button>
        </section>
      ) : (
        <section className="attempts-list" aria-label="Saved Attempts List">
          {filtered.map(({ attempt, summary }) => {
            const isSubmitted = attempt.status === 'submitted';
            const isTestPending = !isSubmitted && attempt.mode === 'test';
            const displayTime = attempt.submittedAt ?? attempt.updatedAt ?? attempt.startedAt;
            const markedCount = Object.values(attempt.markedForReview || {}).filter(Boolean).length;

            return (
              <article
                key={attempt.id}
                className={`attempt-card ${isSubmitted ? 'is-submitted' : 'is-in-progress'}`}
              >
                <div className="attempt-card-head">
                  <div className="attempt-title-block">
                    <div className="attempt-badges-row">
                      <span className={`attempt-status-pill ${isSubmitted ? 'status-submitted' : 'status-progress'}`}>
                        {isSubmitted ? 'Submitted' : 'In Progress'}
                      </span>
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
                        <span
                          className="badge badge-recovered"
                          title="Recovered from previously saved question-level progress"
                        >
                          Recovered Previous Progress
                        </span>
                      )}
                    </div>
                    <h2 className="attempt-name">{attempt.scopeLabel}</h2>
                    <div className="attempt-meta-line">
                      <span>
                        {isSubmitted ? 'Submitted' : 'Last saved'}: <strong>{formatDateTime(displayTime)}</strong>
                      </span>
                      <span>&bull;</span>
                      <span>Attempt ID: <code>{attempt.id}</code></span>
                      {markedCount > 0 && (
                        <>
                          <span>&bull;</span>
                          <span>Marked for Review: <strong>{markedCount}</strong></span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="attempt-card-actions">
                    {isSubmitted ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onViewAttemptReview(attempt.id)}
                      >
                        <FileSearch size={16} /> View Attempt &amp; Solutions
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => onResumeAttempt(attempt.id)}
                      >
                        <Play size={16} /> Resume Test
                      </button>
                    )}
                  </div>
                </div>

                <div className="attempt-metrics-grid">
                  <div className="attempt-metric">
                    <span className="am-label">Attempted</span>
                    <span className="am-val">
                      {summary.attemptedCount} / {summary.totalQuestions}
                    </span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">
                      <CheckCircle2 size={13} className="text-success" /> Correct
                    </span>
                    <span className="am-val text-success">
                      {isTestPending ? 'On Submit' : summary.correctCount}
                    </span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">
                      <XCircle size={13} className="text-danger" /> Incorrect
                    </span>
                    <span className="am-val text-danger">
                      {isTestPending ? 'On Submit' : summary.incorrectCount}
                    </span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">Unanswered</span>
                    <span className="am-val">{summary.unansweredCount}</span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">Score</span>
                    <span className="am-val text-primary">
                      {isTestPending || summary.score === null
                        ? `Max ${summary.maxMarks}M`
                        : `${formatMarksValue(summary.score)} / ${summary.maxMarks}`}
                    </span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">
                      <Target size={13} /> Accuracy
                    </span>
                    <span className="am-val">
                      {isTestPending ? 'On Submit' : `${summary.accuracy}%`}
                    </span>
                  </div>

                  <div className="attempt-metric">
                    <span className="am-label">
                      {attempt.countdownSeconds !== null && !isSubmitted ? (
                        <Timer size={13} />
                      ) : (
                        <Clock size={13} />
                      )}{' '}
                      Time Spent
                    </span>
                    <span className="am-val">
                      {attempt.timeRecorded === false
                        ? 'Not recorded'
                        : formatDurationHuman(attempt.elapsedSeconds)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
};
