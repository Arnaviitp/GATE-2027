-- Migration 001: Persistent quiz & mock test attempts with per-question responses and global user state

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  test_id TEXT NOT NULL,
  test_name TEXT NOT NULL,
  test_code TEXT,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'test', 'revision')),
  revision_filter TEXT,
  status TEXT NOT NULL CHECK (status IN ('in_progress', 'submitted')),
  question_ids_json TEXT NOT NULL,
  current_index INTEGER NOT NULL DEFAULT 0,
  elapsed_seconds INTEGER NOT NULL DEFAULT 0,
  countdown_seconds INTEGER,
  duration_seconds INTEGER,
  is_legacy_recovered INTEGER NOT NULL DEFAULT 0,
  time_recorded INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  submitted_at INTEGER,
  total_questions INTEGER NOT NULL DEFAULT 0,
  attempted_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  incorrect_count INTEGER NOT NULL DEFAULT 0,
  unanswered_count INTEGER NOT NULL DEFAULT 0,
  score REAL,
  max_marks REAL NOT NULL DEFAULT 0,
  accuracy REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_attempts_user_updated
  ON attempts (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_attempts_user_test
  ON attempts (user_id, test_id, status);

CREATE TABLE IF NOT EXISTS attempt_responses (
  attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  answer_json TEXT,
  is_submitted INTEGER NOT NULL DEFAULT 0,
  is_skipped INTEGER NOT NULL DEFAULT 0,
  marked_for_review INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (attempt_id, question_id),
  FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_attempt_responses_attempt
  ON attempt_responses (attempt_id);

CREATE TABLE IF NOT EXISTS user_global_state (
  user_id TEXT PRIMARY KEY,
  bookmarks_json TEXT NOT NULL DEFAULT '[]',
  question_stats_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
