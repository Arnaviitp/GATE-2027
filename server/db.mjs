import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DB_PATH = path.resolve(process.cwd(), 'data', 'gate_attempts.db');
const MIGRATIONS_DIR = path.resolve(process.cwd(), 'db', 'migrations');
const QUESTIONS_PATH = path.resolve(process.cwd(), 'src', 'data', 'questions.json');
const CHAPTERS_PATH = path.resolve(process.cwd(), 'src', 'data', 'chapters.json');

let dbInstance = null;
let questionMapCache = null;
let chapterMapCache = null;

function getQuestionMap() {
  if (questionMapCache) return questionMapCache;
  questionMapCache = new Map();
  try {
    const raw = fs.readFileSync(QUESTIONS_PATH, 'utf8');
    const arr = JSON.parse(raw);
    for (const q of arr) {
      if (q && q.id) questionMapCache.set(q.id, q);
    }
  } catch (err) {
    console.error('[attempts-db] Failed to load questions.json:', err);
  }
  return questionMapCache;
}

function getChapterMap() {
  if (chapterMapCache) return chapterMapCache;
  chapterMapCache = new Map();
  try {
    const raw = fs.readFileSync(CHAPTERS_PATH, 'utf8');
    const arr = JSON.parse(raw);
    for (const c of arr) {
      if (c && c.id) chapterMapCache.set(c.id, c);
    }
  } catch (err) {
    console.error('[attempts-db] Failed to load chapters.json:', err);
  }
  return chapterMapCache;
}

export function isAnswerProvided(q, ans) {
  if (ans === undefined || ans === null) return false;
  if (q?.type === 'MSQ') {
    return Array.isArray(ans) && ans.length > 0;
  }
  return typeof ans === 'string' && ans.trim().length > 0;
}

export function checkAnswer(q, ans) {
  if (!q || !isAnswerProvided(q, ans)) return false;

  if (q.type === 'MCQ') {
    const userStr = Array.isArray(ans) ? String(ans[0] ?? '') : String(ans).trim().toUpperCase();
    return userStr === String(q.correctAnswer).trim().toUpperCase();
  }

  if (q.type === 'MSQ') {
    const userArr = Array.isArray(ans) ? [...ans].map((x) => String(x).trim().toUpperCase()).sort() : [];
    const correctArr = Array.isArray(q.correctAnswer)
      ? [...q.correctAnswer].map((x) => String(x).trim().toUpperCase()).sort()
      : [];
    if (userArr.length === 0 || userArr.length !== correctArr.length) return false;
    return userArr.every((val, idx) => val === correctArr[idx]);
  }

  if (q.type === 'NAT') {
    const raw = typeof ans === 'string' ? ans.trim() : '';
    if (!raw) return false;
    const num = Number(raw);
    if (!Number.isFinite(num)) return false;

    if (q.natRange) {
      const eps = 1e-6;
      return num >= q.natRange.min - eps && num <= q.natRange.max + eps;
    }

    const expected = Number(String(q.correctAnswer).trim());
    if (!Number.isFinite(expected)) return false;
    return Math.abs(num - expected) <= 1e-6;
  }

  return false;
}

export function getQuestionEarnedMarks(q, ans) {
  if (!q || !isAnswerProvided(q, ans)) return 0;
  if (checkAnswer(q, ans)) return Number(q.marks || 0);
  if (q.type === 'MCQ') {
    return -(Number(q.marks || 0) / 3);
  }
  return 0;
}

export function computeAttemptSummary(questionIds, answers, submitted, mode, status) {
  const qMap = getQuestionMap();
  const totalQuestions = questionIds.length;
  let attemptedCount = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;
  let score = 0;
  let maxMarks = 0;

  const canEvaluate = status === 'submitted' || mode !== 'test';

  for (const qid of questionIds) {
    const q = qMap.get(qid);
    if (!q) continue;
    maxMarks += Number(q.marks || 0);
    const ans = answers[qid];
    const hasAns = isAnswerProvided(q, ans);

    if (hasAns) {
      attemptedCount++;
      if (canEvaluate && (status === 'submitted' || submitted[qid])) {
        const ok = checkAnswer(q, ans);
        score += getQuestionEarnedMarks(q, ans);
        if (ok) correctCount++;
        else incorrectCount++;
      }
    } else {
      unansweredCount++;
    }
  }

  const evaluatedCount = correctCount + incorrectCount;
  const accuracy = evaluatedCount > 0 ? Math.round((correctCount / evaluatedCount) * 100) : 0;

  return {
    totalQuestions,
    attemptedCount,
    correctCount,
    incorrectCount,
    unansweredCount,
    score: canEvaluate ? Math.round(score * 100) / 100 : null,
    maxMarks: Math.round(maxMarks * 100) / 100,
    accuracy,
  };
}

function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at INTEGER NOT NULL
    );
  `);

  if (!fs.existsSync(MIGRATIONS_DIR)) return;
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const appliedStmt = db.prepare('SELECT id FROM schema_migrations');
  const applied = new Set(appliedStmt.all().map((r) => r.id));

  const insertMig = db.prepare('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)');

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(sql);
      insertMig.run(file, Date.now());
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

export function getDb(customPath) {
  if (dbInstance && !customPath) return dbInstance;
  const dbPath = customPath || process.env.GATE_DB_PATH || DEFAULT_DB_PATH;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  runMigrations(db);
  if (!customPath) dbInstance = db;
  return db;
}

function hydrateAttemptRow(db, row) {
  if (!row) return null;
  const responses = db
    .prepare(
      'SELECT question_id, answer_json, is_submitted, is_skipped, marked_for_review, updated_at FROM attempt_responses WHERE attempt_id = ?'
    )
    .all(row.id);

  const answers = {};
  const submitted = {};
  const skipped = {};
  const markedForReview = {};
  const responseTimestamps = {};

  for (const r of responses) {
    if (r.answer_json !== null && r.answer_json !== undefined) {
      try {
        const parsed = JSON.parse(r.answer_json);
        if (parsed !== null && parsed !== undefined) {
          answers[r.question_id] = parsed;
        }
      } catch {
        // ignore malformed answer_json
      }
    }
    if (r.is_submitted) submitted[r.question_id] = true;
    if (r.is_skipped) skipped[r.question_id] = true;
    if (r.marked_for_review) markedForReview[r.question_id] = true;
    if (typeof r.updated_at === 'number') responseTimestamps[r.question_id] = r.updated_at;
  }

  let questionIds = [];
  try {
    questionIds = JSON.parse(row.question_ids_json);
  } catch {
    questionIds = [];
  }

  const chapterMap = getChapterMap();
  const ch = chapterMap.get(row.test_id);

  return {
    id: row.id,
    userId: row.user_id,
    scopeId: row.test_id,
    scopeLabel: row.test_name,
    testCode: row.test_code || ch?.shortCode || null,
    kind: ch?.kind || (row.test_id?.startsWith('mock_') ? 'mock' : 'practice'),
    mode: row.mode,
    revisionFilter: row.revision_filter || undefined,
    status: row.status,
    questionIds,
    currentIndex: row.current_index,
    answers,
    submitted,
    skipped,
    markedForReview,
    responseTimestamps,
    elapsedSeconds: row.elapsed_seconds,
    countdownSeconds: row.countdown_seconds ?? null,
    durationSeconds: row.duration_seconds ?? null,
    isLegacyRecovered: !!row.is_legacy_recovered,
    timeRecorded: row.time_recorded !== 0,
    version: row.version,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    submittedAt: row.submitted_at ?? null,
    summary: {
      totalQuestions: row.total_questions,
      attemptedCount: row.attempted_count,
      correctCount: row.correct_count,
      incorrectCount: row.incorrect_count,
      unansweredCount: row.unanswered_count,
      score: row.score ?? null,
      maxMarks: row.max_marks,
      accuracy: row.accuracy,
    },
  };
}

export function listAttempts(db, userId) {
  const rows = db
    .prepare('SELECT * FROM attempts WHERE user_id = ? ORDER BY COALESCE(submitted_at, updated_at) DESC, updated_at DESC')
    .all(userId);
  return rows.map((row) => hydrateAttemptRow(db, row));
}

export function getAttemptById(db, id, userId) {
  const row = userId
    ? db.prepare('SELECT * FROM attempts WHERE id = ? AND user_id = ?').get(id, userId)
    : db.prepare('SELECT * FROM attempts WHERE id = ?').get(id);
  return hydrateAttemptRow(db, row);
}

function normalizeIncomingAttempt(payload, userId) {
  const chMap = getChapterMap();
  const scopeId = String(payload.scopeId || payload.testId || 'unknown');
  const ch = chMap.get(scopeId);
  const questionIds = Array.isArray(payload.questionIds) ? payload.questionIds.map(String) : [];
  const mode = ['practice', 'test', 'revision'].includes(payload.mode) ? payload.mode : 'practice';
  const status = payload.status === 'submitted' || payload.testFinished ? 'submitted' : 'in_progress';
  const now = Date.now();
  const updatedAt = typeof payload.updatedAt === 'number' && Number.isFinite(payload.updatedAt) ? payload.updatedAt : now;
  const startedAt = typeof payload.startedAt === 'number' && Number.isFinite(payload.startedAt) ? payload.startedAt : updatedAt;
  const submittedAt =
    status === 'submitted'
      ? typeof payload.submittedAt === 'number' && Number.isFinite(payload.submittedAt)
        ? payload.submittedAt
        : updatedAt
      : null;

  return {
    id: String(payload.id),
    userId: String(payload.userId || userId || 'local-student'),
    scopeId,
    scopeLabel: String(payload.scopeLabel || ch?.name || scopeId),
    testCode: payload.testCode || ch?.shortCode || null,
    mode,
    revisionFilter: payload.revisionFilter || null,
    status,
    questionIds,
    currentIndex: Math.max(0, Math.min(Number(payload.currentIndex || 0), Math.max(0, questionIds.length - 1))),
    answers: payload.answers && typeof payload.answers === 'object' ? payload.answers : {},
    submitted: payload.submitted && typeof payload.submitted === 'object' ? payload.submitted : {},
    skipped: payload.skipped && typeof payload.skipped === 'object' ? payload.skipped : {},
    markedForReview:
      payload.markedForReview && typeof payload.markedForReview === 'object' ? payload.markedForReview : {},
    responseTimestamps:
      payload.responseTimestamps && typeof payload.responseTimestamps === 'object' ? payload.responseTimestamps : {},
    elapsedSeconds: Math.max(0, Math.floor(Number(payload.elapsedSeconds || 0))),
    countdownSeconds:
      typeof payload.countdownSeconds === 'number' && Number.isFinite(payload.countdownSeconds)
        ? Math.max(0, Math.floor(payload.countdownSeconds))
        : null,
    durationSeconds:
      typeof payload.durationSeconds === 'number' && Number.isFinite(payload.durationSeconds)
        ? Math.max(0, Math.floor(payload.durationSeconds))
        : ch?.durationMinutes
        ? ch.durationMinutes * 60
        : null,
    isLegacyRecovered: payload.isLegacyRecovered ? 1 : 0,
    timeRecorded: payload.timeRecorded === false ? 0 : 1,
    version: Math.max(1, Math.floor(Number(payload.version || 1))),
    startedAt,
    updatedAt,
    submittedAt,
  };
}

export function upsertAttempt(db, payload, defaultUserId = 'local-student') {
  const incoming = normalizeIncomingAttempt(payload, defaultUserId);
  if (!incoming.id || incoming.questionIds.length === 0) {
    throw new Error('Attempt id and non-empty questionIds are required');
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const existingRow = db.prepare('SELECT * FROM attempts WHERE id = ?').get(incoming.id);

    if (existingRow) {
      // Never allow reverting a submitted attempt back to in_progress or mutating a finalized submission with older/same version
      if (existingRow.status === 'submitted') {
        const existingAttempt = hydrateAttemptRow(db, existingRow);
        db.exec('COMMIT');
        return { attempt: existingAttempt, ignoredStale: true };
      }

      const existingResps = db
        .prepare('SELECT * FROM attempt_responses WHERE attempt_id = ?')
        .all(incoming.id);
      const existingRespMap = new Map(existingResps.map((r) => [r.question_id, r]));

      const isIncomingNewerMeta =
        incoming.version > existingRow.version ||
        (incoming.version === existingRow.version && incoming.updatedAt >= existingRow.updated_at);

      // Merge per-question responses monotonically by timestamp
      const mergedAnswers = {};
      const mergedSubmitted = {};
      const mergedSkipped = {};
      const mergedMarked = {};
      const upsertRespStmt = db.prepare(`
        INSERT INTO attempt_responses (attempt_id, question_id, answer_json, is_submitted, is_skipped, marked_for_review, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (attempt_id, question_id) DO UPDATE SET
          answer_json = excluded.answer_json,
          is_submitted = excluded.is_submitted,
          is_skipped = excluded.is_skipped,
          marked_for_review = excluded.marked_for_review,
          updated_at = excluded.updated_at
        WHERE excluded.updated_at >= attempt_responses.updated_at
      `);

      const allQids = new Set([
        ...incoming.questionIds,
        ...existingRespMap.keys(),
        ...Object.keys(incoming.answers),
        ...Object.keys(incoming.markedForReview),
        ...Object.keys(incoming.skipped),
        ...Object.keys(incoming.submitted),
      ]);

      for (const qid of allQids) {
        const ex = existingRespMap.get(qid);
        const incAns = incoming.answers[qid];
        const incSub = !!incoming.submitted[qid];
        const incSkip = !!incoming.skipped[qid];
        const incMark = !!incoming.markedForReview[qid];
        const hasIncState =
          incAns !== undefined || incSub || incSkip || incMark || qid in incoming.responseTimestamps;

        const incTs =
          typeof incoming.responseTimestamps[qid] === 'number'
            ? incoming.responseTimestamps[qid]
            : isIncomingNewerMeta
            ? incoming.updatedAt
            : 0;

        if (ex && ex.updated_at > incTs) {
          // Existing response on server is strictly newer -> preserve it!
          if (ex.answer_json !== null && ex.answer_json !== undefined) {
            try {
              const p = JSON.parse(ex.answer_json);
              if (p !== null && p !== undefined) mergedAnswers[qid] = p;
            } catch {
              // ignore
            }
          }
          if (ex.is_submitted) mergedSubmitted[qid] = true;
          if (ex.is_skipped) mergedSkipped[qid] = true;
          if (ex.marked_for_review) mergedMarked[qid] = true;
        } else if (hasIncState || (ex && isIncomingNewerMeta)) {
          const finalTs = Math.max(incTs, ex?.updated_at || 0);
          const finalAnsJson = incAns !== undefined ? JSON.stringify(incAns) : null;
          upsertRespStmt.run(
            incoming.id,
            qid,
            finalAnsJson,
            incSub ? 1 : 0,
            incSkip ? 1 : 0,
            incMark ? 1 : 0,
            finalTs
          );
          if (incAns !== undefined) mergedAnswers[qid] = incAns;
          if (incSub) mergedSubmitted[qid] = true;
          if (incSkip) mergedSkipped[qid] = true;
          if (incMark) mergedMarked[qid] = true;
        }
      }

      const finalStatus = incoming.status === 'submitted' ? 'submitted' : existingRow.status;
      const finalCurrentIndex = isIncomingNewerMeta ? incoming.currentIndex : existingRow.current_index;
      const finalElapsed = Math.max(existingRow.elapsed_seconds, incoming.elapsedSeconds);
      const finalCountdown =
        existingRow.countdown_seconds !== null && incoming.countdownSeconds !== null
          ? Math.min(existingRow.countdown_seconds, incoming.countdownSeconds)
          : incoming.countdownSeconds ?? existingRow.countdown_seconds;
      const finalVersion = Math.max(existingRow.version, incoming.version);
      const finalUpdatedAt = Math.max(existingRow.updated_at, incoming.updatedAt);
      const finalSubmittedAt = finalStatus === 'submitted' ? incoming.submittedAt ?? finalUpdatedAt : null;

      const summary = computeAttemptSummary(
        incoming.questionIds,
        mergedAnswers,
        mergedSubmitted,
        incoming.mode,
        finalStatus
      );

      db.prepare(`
        UPDATE attempts SET
          current_index = ?,
          elapsed_seconds = ?,
          countdown_seconds = ?,
          status = ?,
          version = ?,
          updated_at = ?,
          submitted_at = ?,
          total_questions = ?,
          attempted_count = ?,
          correct_count = ?,
          incorrect_count = ?,
          unanswered_count = ?,
          score = ?,
          max_marks = ?,
          accuracy = ?
        WHERE id = ?
      `).run(
        finalCurrentIndex,
        finalElapsed,
        finalCountdown,
        finalStatus,
        finalVersion,
        finalUpdatedAt,
        finalSubmittedAt,
        summary.totalQuestions,
        summary.attemptedCount,
        summary.correctCount,
        summary.incorrectCount,
        summary.unansweredCount,
        summary.score,
        summary.maxMarks,
        summary.accuracy,
        incoming.id
      );

      const saved = getAttemptById(db, incoming.id);
      db.exec('COMMIT');
      return { attempt: saved, ignoredStale: !isIncomingNewerMeta && finalStatus !== 'submitted' };
    }

    // New attempt insert
    const summary = computeAttemptSummary(
      incoming.questionIds,
      incoming.answers,
      incoming.submitted,
      incoming.mode,
      incoming.status
    );

    db.prepare(`
      INSERT INTO attempts (
        id, user_id, test_id, test_name, test_code, mode, revision_filter, status,
        question_ids_json, current_index, elapsed_seconds, countdown_seconds, duration_seconds,
        is_legacy_recovered, time_recorded, version, started_at, updated_at, submitted_at,
        total_questions, attempted_count, correct_count, incorrect_count, unanswered_count,
        score, max_marks, accuracy
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incoming.id,
      incoming.userId,
      incoming.scopeId,
      incoming.scopeLabel,
      incoming.testCode,
      incoming.mode,
      incoming.revisionFilter,
      incoming.status,
      JSON.stringify(incoming.questionIds),
      incoming.currentIndex,
      incoming.elapsedSeconds,
      incoming.countdownSeconds,
      incoming.durationSeconds,
      incoming.isLegacyRecovered,
      incoming.timeRecorded,
      incoming.version,
      incoming.startedAt,
      incoming.updatedAt,
      incoming.submittedAt,
      summary.totalQuestions,
      summary.attemptedCount,
      summary.correctCount,
      summary.incorrectCount,
      summary.unansweredCount,
      summary.score,
      summary.maxMarks,
      summary.accuracy
    );

    const insertRespStmt = db.prepare(`
      INSERT INTO attempt_responses (attempt_id, question_id, answer_json, is_submitted, is_skipped, marked_for_review, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const respKeys = new Set([
      ...Object.keys(incoming.answers),
      ...Object.keys(incoming.submitted),
      ...Object.keys(incoming.skipped),
      ...Object.keys(incoming.markedForReview),
    ]);

    for (const qid of respKeys) {
      const ans = incoming.answers[qid];
      const ts =
        typeof incoming.responseTimestamps[qid] === 'number'
          ? incoming.responseTimestamps[qid]
          : incoming.updatedAt;
      insertRespStmt.run(
        incoming.id,
        qid,
        ans !== undefined ? JSON.stringify(ans) : null,
        incoming.submitted[qid] ? 1 : 0,
        incoming.skipped[qid] ? 1 : 0,
        incoming.markedForReview[qid] ? 1 : 0,
        ts
      );
    }

    const saved = getAttemptById(db, incoming.id);
    db.exec('COMMIT');
    return { attempt: saved, ignoredStale: false };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getGlobalState(db, userId) {
  const row = db
    .prepare('SELECT user_id, bookmarks_json, question_stats_json, updated_at FROM user_global_state WHERE user_id = ?')
    .get(userId);
  if (!row) {
    return { userId, bookmarks: [], attempts: {}, updatedAt: 0 };
  }
  let bookmarks = [];
  let attempts = {};
  try {
    bookmarks = JSON.parse(row.bookmarks_json);
  } catch {
    bookmarks = [];
  }
  try {
    attempts = JSON.parse(row.question_stats_json);
  } catch {
    attempts = {};
  }
  return {
    userId: row.user_id,
    bookmarks: Array.isArray(bookmarks) ? bookmarks : [],
    attempts: attempts && typeof attempts === 'object' ? attempts : {},
    updatedAt: row.updated_at,
  };
}

export function saveGlobalState(db, userId, payload) {
  const incomingBookmarks = Array.isArray(payload.bookmarks) ? payload.bookmarks : [];
  const incomingAttempts = payload.attempts && typeof payload.attempts === 'object' ? payload.attempts : {};
  const incomingUpdatedAt = typeof payload.updatedAt === 'number' ? payload.updatedAt : Date.now();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = getGlobalState(db, userId);
    const mergedAttempts = { ...existing.attempts };
    for (const [qid, stat] of Object.entries(incomingAttempts)) {
      if (!stat || typeof stat !== 'object') continue;
      const ex = mergedAttempts[qid];
      if (!ex || (stat.updatedAt || 0) >= (ex.updatedAt || 0)) {
        mergedAttempts[qid] = stat;
      }
    }
    const mergedBookmarks =
      incomingUpdatedAt >= existing.updatedAt
        ? Array.from(new Set(incomingBookmarks))
        : Array.from(new Set([...existing.bookmarks, ...incomingBookmarks]));

    const finalUpdatedAt = Math.max(existing.updatedAt, incomingUpdatedAt);

    db.prepare(`
      INSERT INTO user_global_state (user_id, bookmarks_json, question_stats_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (user_id) DO UPDATE SET
        bookmarks_json = excluded.bookmarks_json,
        question_stats_json = excluded.question_stats_json,
        updated_at = excluded.updated_at
    `).run(userId, JSON.stringify(mergedBookmarks), JSON.stringify(mergedAttempts), finalUpdatedAt);

    db.exec('COMMIT');
    return {
      userId,
      bookmarks: mergedBookmarks,
      attempts: mergedAttempts,
      updatedAt: finalUpdatedAt,
    };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
