import type {
  AppView,
  AttemptRecord,
  Chapter,
  GlobalStats,
  Question,
  QuizSession,
} from '../types';
import { calculateAttemptSummary } from './grading';

export function sessionToAttempt(
  session: QuizSession,
  userId: string,
  chapterMap: Record<string, Chapter>,
  questionMap: Record<string, Question>
): AttemptRecord {
  const ch = chapterMap[session.scopeId];
  const status = session.testFinished ? 'submitted' : 'in_progress';
  const durationSeconds =
    typeof session.durationSeconds === 'number'
      ? session.durationSeconds
      : ch?.durationMinutes
      ? ch.durationMinutes * 60
      : null;

  const base: AttemptRecord = {
    id: session.id,
    userId,
    scopeId: session.scopeId,
    scopeLabel: session.scopeLabel,
    testCode: ch?.shortCode || null,
    kind: ch?.kind || (session.scopeId.startsWith('mock_') ? 'mock' : 'practice'),
    mode: session.mode,
    revisionFilter: session.revisionFilter,
    status,
    questionIds: session.questionIds,
    currentIndex: session.currentIndex,
    answers: session.answers || {},
    submitted: session.submitted || {},
    skipped: session.skipped || {},
    markedForReview: session.markedForReview || {},
    responseTimestamps: session.responseTimestamps || {},
    elapsedSeconds: session.elapsedSeconds || 0,
    countdownSeconds: session.countdownSeconds ?? null,
    durationSeconds,
    isLegacyRecovered: false,
    timeRecorded: true,
    version: session.version ?? 1,
    startedAt: session.startedAt ?? session.updatedAt,
    updatedAt: session.updatedAt,
    submittedAt: status === 'submitted' ? session.submittedAt ?? session.updatedAt : null,
  };

  base.summary = calculateAttemptSummary(base, questionMap);
  return base;
}

export function attemptToSession(attempt: AttemptRecord, view: AppView): QuizSession {
  return {
    id: attempt.id,
    mode: attempt.mode,
    revisionFilter: attempt.revisionFilter,
    scopeId: attempt.scopeId,
    scopeLabel: attempt.scopeLabel,
    questionIds: attempt.questionIds,
    currentIndex: Math.max(0, Math.min(attempt.currentIndex || 0, Math.max(0, attempt.questionIds.length - 1))),
    answers: attempt.answers || {},
    submitted: attempt.submitted || {},
    skipped: attempt.skipped || {},
    markedForReview: attempt.markedForReview || {},
    responseTimestamps: attempt.responseTimestamps || {},
    testFinished: attempt.status === 'submitted',
    elapsedSeconds: attempt.elapsedSeconds || 0,
    countdownSeconds: attempt.countdownSeconds ?? null,
    durationSeconds: attempt.durationSeconds ?? null,
    view,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    version: attempt.version,
    updatedAt: attempt.updatedAt,
  };
}

export function mergeAttemptRecords(
  local: AttemptRecord,
  remote: AttemptRecord,
  questionMap: Record<string, Question>
): AttemptRecord {
  // Submitted status is immutable and always wins over in_progress
  if (remote.status === 'submitted' && local.status !== 'submitted') {
    const out = { ...remote };
    out.summary = calculateAttemptSummary(out, questionMap);
    return out;
  }
  if (local.status === 'submitted' && remote.status !== 'submitted') {
    const out = { ...local };
    out.summary = calculateAttemptSummary(out, questionMap);
    return out;
  }
  if (local.status === 'submitted' && remote.status === 'submitted') {
    const chosen = remote.updatedAt >= local.updatedAt ? remote : local;
    const out = { ...chosen };
    out.summary = calculateAttemptSummary(out, questionMap);
    return out;
  }

  const localIsNewer =
    local.version > remote.version ||
    (local.version === remote.version && local.updatedAt >= remote.updatedAt);

  const answers: Record<string, AttemptRecord['answers'][string]> = {};
  const submitted: Record<string, boolean> = {};
  const skipped: Record<string, boolean> = {};
  const markedForReview: Record<string, boolean> = {};
  const responseTimestamps: Record<string, number> = {};

  const allQids = new Set([
    ...local.questionIds,
    ...remote.questionIds,
    ...Object.keys(local.answers || {}),
    ...Object.keys(remote.answers || {}),
    ...Object.keys(local.markedForReview || {}),
    ...Object.keys(remote.markedForReview || {}),
  ]);

  for (const qid of allQids) {
    const lTs = local.responseTimestamps?.[qid] ?? (localIsNewer ? local.updatedAt : 0);
    const rTs = remote.responseTimestamps?.[qid] ?? (!localIsNewer ? remote.updatedAt : 0);
    const useLocal = lTs >= rTs;
    const src = useLocal ? local : remote;
    if (src.answers?.[qid] !== undefined) answers[qid] = src.answers[qid];
    if (src.submitted?.[qid]) submitted[qid] = true;
    if (src.skipped?.[qid]) skipped[qid] = true;
    if (src.markedForReview?.[qid]) markedForReview[qid] = true;
    const maxTs = Math.max(lTs, rTs);
    if (maxTs > 0) responseTimestamps[qid] = maxTs;
  }

  const merged: AttemptRecord = {
    ...(localIsNewer ? local : remote),
    answers,
    submitted,
    skipped,
    markedForReview,
    responseTimestamps,
    elapsedSeconds: Math.max(local.elapsedSeconds || 0, remote.elapsedSeconds || 0),
    countdownSeconds:
      local.countdownSeconds !== null && remote.countdownSeconds !== null
        ? Math.min(local.countdownSeconds, remote.countdownSeconds)
        : local.countdownSeconds ?? remote.countdownSeconds,
    version: Math.max(local.version || 1, remote.version || 1),
    updatedAt: Math.max(local.updatedAt || 0, remote.updatedAt || 0),
  };

  merged.summary = calculateAttemptSummary(merged, questionMap);
  return merged;
}

export function recoverLegacyAttempts(opts: {
  existingAttempts: Record<string, AttemptRecord>;
  session: QuizSession | null;
  stats: GlobalStats;
  chapters: Chapter[];
  questions: Question[];
  questionMap: Record<string, Question>;
  chapterMap: Record<string, Chapter>;
  userId: string;
  legacyAlreadyMigrated: boolean;
}): {
  attempts: Record<string, AttemptRecord>;
  recoveredIds: string[];
} {
  const next: Record<string, AttemptRecord> = { ...opts.existingAttempts };
  const recoveredIds: string[] = [];

  // 1. Recover any existing active/finished session from gate_cse_2027_session_v1
  if (opts.session && Array.isArray(opts.session.questionIds) && opts.session.questionIds.length > 0) {
    const fromSession = sessionToAttempt(opts.session, opts.userId, opts.chapterMap, opts.questionMap);
    const existing = next[fromSession.id];
    if (!existing) {
      next[fromSession.id] = fromSession;
      recoveredIds.push(fromSession.id);
    } else {
      const merged = mergeAttemptRecords(fromSession, existing, opts.questionMap);
      next[fromSession.id] = merged;
    }
  }

  // 2. Recover previously attempted mock tests stored in gate_cse_2027_stats_v1 (stats.attempts)
  if (!opts.legacyAlreadyMigrated) {
    const mockChapters = opts.chapters.filter((c) => c.kind === 'mock');
    for (const mockCh of mockChapters) {
      const legacyId = `legacy_recovered_${mockCh.id}`;
      if (next[legacyId]) continue;

      const mockQuestions = opts.questions.filter((q) => q.chapterId === mockCh.id);
      if (mockQuestions.length === 0) continue;

      // Check if an existing attempt for this mock already accounts for all stats.attempts entries
      const matchingAttempts = Object.values(next).filter((a) => a.scopeId === mockCh.id);
      const alreadyCovered = matchingAttempts.some((a) => {
        if (a.status === 'submitted') return true;
        // If an in-progress attempt already contains every mock question recorded in stats.attempts, don't duplicate
        return mockQuestions.every((q) => !opts.stats.attempts[q.id] || a.answers[q.id] !== undefined);
      });
      if (alreadyCovered) continue;

      const answers: AttemptRecord['answers'] = {};
      const submitted: Record<string, boolean> = {};
      const responseTimestamps: Record<string, number> = {};
      let minTs = Infinity;
      let maxTs = 0;
      let count = 0;

      for (const q of mockQuestions) {
        const stat = opts.stats.attempts[q.id];
        if (!stat) continue;
        count++;
        answers[q.id] = stat.lastAnswer;
        submitted[q.id] = true;
        const ts = typeof stat.updatedAt === 'number' && stat.updatedAt > 0 ? stat.updatedAt : Date.now();
        responseTimestamps[q.id] = ts;
        if (ts < minTs) minTs = ts;
        if (ts > maxTs) maxTs = ts;
      }

      if (count > 0) {
        const now = Date.now();
        const startedAt = Number.isFinite(minTs) ? minTs : now;
        const updatedAt = maxTs > 0 ? maxTs : now;
        const recovered: AttemptRecord = {
          id: legacyId,
          userId: opts.userId,
          scopeId: mockCh.id,
          scopeLabel: mockCh.name,
          testCode: mockCh.shortCode,
          kind: 'mock',
          mode: 'test',
          status: 'submitted',
          questionIds: mockQuestions.map((q) => q.id),
          currentIndex: 0,
          answers,
          submitted,
          skipped: {},
          markedForReview: {},
          responseTimestamps,
          elapsedSeconds: 0,
          countdownSeconds: null,
          durationSeconds: (mockCh.durationMinutes ?? 180) * 60,
          isLegacyRecovered: true,
          timeRecorded: false,
          version: 1,
          startedAt,
          updatedAt,
          submittedAt: updatedAt,
        };
        recovered.summary = calculateAttemptSummary(recovered, opts.questionMap);
        next[legacyId] = recovered;
        recoveredIds.push(legacyId);
      }
    }
  }

  return { attempts: next, recoveredIds };
}

export async function fetchServerAttempts(userId: string): Promise<AttemptRecord[] | null> {
  try {
    const res = await fetch(`/api/attempts?userId=${encodeURIComponent(userId)}`, {
      method: 'GET',
      headers: { 'X-User-Id': userId },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && Array.isArray(data.attempts)) {
      return data.attempts as AttemptRecord[];
    }
    return null;
  } catch {
    return null;
  }
}

export async function pushAttemptToServer(
  attempt: AttemptRecord
): Promise<{ ok: boolean; attempt?: AttemptRecord }> {
  try {
    const res = await fetch(`/api/attempts/${encodeURIComponent(attempt.id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': attempt.userId,
      },
      body: JSON.stringify({ userId: attempt.userId, attempt }),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    if (data?.ok && data.attempt) {
      return { ok: true, attempt: data.attempt as AttemptRecord };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function syncAttemptsBatch(
  attempts: AttemptRecord[],
  userId: string
): Promise<{ ok: boolean; attempts?: AttemptRecord[] }> {
  if (attempts.length === 0) return { ok: true, attempts: [] };
  try {
    const res = await fetch('/api/attempts/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': userId,
      },
      body: JSON.stringify({ userId, attempts }),
    });
    if (!res.ok) return { ok: false };
    const data = await res.json();
    if (data?.ok && Array.isArray(data.attempts)) {
      return { ok: true, attempts: data.attempts as AttemptRecord[] };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export function flushAttemptKeepalive(attempt: AttemptRecord): void {
  try {
    const payload = JSON.stringify({ userId: attempt.userId, attempt });
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      const sent = navigator.sendBeacon('/api/attempts/sync', blob);
      if (sent) return;
    }
    void fetch('/api/attempts/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': attempt.userId,
      },
      body: payload,
      keepalive: true,
    }).catch(() => {
      // ignore unload errors; localStorage already holds the latest snapshot
    });
  } catch {
    // ignore
  }
}

export async function syncGlobalStatsToServer(userId: string, stats: GlobalStats): Promise<void> {
  try {
    await fetch('/api/stats', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-User-Id': userId,
      },
      body: JSON.stringify({
        userId,
        bookmarks: stats.bookmarks,
        attempts: stats.attempts,
        updatedAt: Date.now(),
      }),
    });
  } catch {
    // ignore network errors
  }
}

export async function fetchGlobalStatsFromServer(userId: string): Promise<GlobalStats | null> {
  try {
    const res = await fetch(`/api/stats?userId=${encodeURIComponent(userId)}`, {
      method: 'GET',
      headers: { 'X-User-Id': userId },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.ok && data.state) {
      return {
        bookmarks: Array.isArray(data.state.bookmarks) ? data.state.bookmarks : [],
        attempts:
          data.state.attempts && typeof data.state.attempts === 'object' ? data.state.attempts : {},
      };
    }
    return null;
  } catch {
    return null;
  }
}
