import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const DB_PATH = path.resolve(DATA_DIR, 'thinkcode.db');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS learning_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'general',
    subject TEXT NOT NULL,
    topic TEXT NOT NULL,
    programming_language TEXT,
    problem TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'text',
    attachment_name TEXT,
    attachment_mime TEXT,
    attachment_path TEXT,
    concept_card_json TEXT NOT NULL,
    current_turn INTEGER NOT NULL DEFAULT 0,
    hints_used INTEGER NOT NULL DEFAULT 0,
    clarification_used INTEGER NOT NULL DEFAULT 0,
    session_status TEXT NOT NULL DEFAULT 'ready',
    understanding_label TEXT,
    assessment_explanation_en TEXT,
    assessment_explanation_hinglish TEXT,
    next_step_en TEXT,
    next_step_hinglish TEXT,
    next_practice_prompt TEXT,
    solution_revealed INTEGER NOT NULL DEFAULT 0,
    study_seconds INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS learner_responses (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    turn_number INTEGER NOT NULL,
    response_text TEXT NOT NULL,
    code_submission TEXT,
    evaluation TEXT NOT NULL,
    feedback_en TEXT NOT NULL,
    feedback_hinglish TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS session_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    kind TEXT NOT NULL,
    content_en TEXT NOT NULL,
    content_hinglish TEXT NOT NULL,
    code_snippet TEXT,
    visual_json TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES learning_sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS learning_progress (
    user_id TEXT PRIMARY KEY,
    completed_sessions INTEGER NOT NULL DEFAULT 0,
    understood_count INTEGER NOT NULL DEFAULT 0,
    partial_count INTEGER NOT NULL DEFAULT 0,
    needs_practice_count INTEGER NOT NULL DEFAULT 0,
    streak_days INTEGER NOT NULL DEFAULT 0,
    last_active_date TEXT,
    total_study_seconds INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user_created ON learning_sessions(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_messages_session_created ON session_messages(session_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS idx_responses_session_turn ON learner_responses(session_id, turn_number ASC);
`);

export function recomputeUserProgress(userId: string): void {
  const now = new Date().toISOString();
  const rows = db
    .prepare(
      `SELECT session_status, understanding_label, study_seconds, created_at
       FROM learning_sessions
       WHERE user_id = ?
       ORDER BY created_at DESC`
    )
    .all(userId) as Array<{
    session_status: string;
    understanding_label: string | null;
    study_seconds: number;
    created_at: string;
  }>;

  let completed = 0;
  let understood = 0;
  let partial = 0;
  let needsPractice = 0;
  let totalStudySeconds = 0;
  const activeDates = new Set<string>();

  for (const row of rows) {
    totalStudySeconds += Number(row.study_seconds || 0);
    activeDates.add(row.created_at.slice(0, 10));
    if (row.session_status === 'completed') {
      completed += 1;
      if (row.understanding_label === 'UNDERSTOOD') understood += 1;
      else if (row.understanding_label === 'PARTIALLY_UNDERSTOOD') partial += 1;
      else if (row.understanding_label === 'NEEDS_PRACTICE') needsPractice += 1;
    }
  }

  // Compute consecutive day streak ending today or yesterday
  const sortedDates = Array.from(activeDates).sort().reverse();
  let streak = 0;
  if (sortedDates.length > 0) {
    const todayStr = new Date().toISOString().slice(0, 10);
    const yesterdayStr = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    if (sortedDates[0] === todayStr || sortedDates[0] === yesterdayStr) {
      streak = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const prev = new Date(sortedDates[i - 1] + 'T00:00:00Z').getTime();
        const curr = new Date(sortedDates[i] + 'T00:00:00Z').getTime();
        if (prev - curr === 86400000) {
          streak += 1;
        } else {
          break;
        }
      }
    }
  }

  const lastActiveDate = sortedDates[0] ?? null;

  db.prepare(
    `INSERT INTO learning_progress (
      user_id, completed_sessions, understood_count, partial_count,
      needs_practice_count, streak_days, last_active_date, total_study_seconds, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      completed_sessions = excluded.completed_sessions,
      understood_count = excluded.understood_count,
      partial_count = excluded.partial_count,
      needs_practice_count = excluded.needs_practice_count,
      streak_days = excluded.streak_days,
      last_active_date = excluded.last_active_date,
      total_study_seconds = excluded.total_study_seconds,
      updated_at = excluded.updated_at`
  ).run(
    userId,
    completed,
    understood,
    partial,
    needsPractice,
    streak,
    lastActiveDate,
    totalStudySeconds,
    now
  );
}
