-- Training plan, logs, and the Strava link for one athlete.
-- Safe to run more than once. The app also records applied files in schema_migrations.

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  session_date DATE NOT NULL,
  phase TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  venue TEXT,
  summary TEXT,
  coach_note TEXT,
  include_warmup BOOLEAN NOT NULL DEFAULT TRUE,
  blocks JSONB NOT NULL,
  source TEXT NOT NULL DEFAULT 'file',
  edited BOOLEAN NOT NULL DEFAULT FALSE,
  rpe INTEGER,
  athlete_note TEXT,
  warmup_done BOOLEAN NOT NULL DEFAULT FALSE,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_date_idx ON sessions (session_date);

CREATE TABLE IF NOT EXISTS set_logs (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  exercise_key TEXT NOT NULL,
  exercise_name TEXT NOT NULL,
  log_kind TEXT NOT NULL,
  set_index INTEGER NOT NULL,
  weight NUMERIC,
  weight_unit TEXT,
  reps NUMERIC,
  distance NUMERIC,
  distance_unit TEXT,
  duration_sec INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (session_id, exercise_key, set_index)
);

CREATE INDEX IF NOT EXISTS set_logs_session_idx ON set_logs (session_id);

CREATE TABLE IF NOT EXISTS strava_connection (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  athlete_id BIGINT,
  athlete_name TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  scope TEXT,
  last_sync_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS strava_activities (
  id BIGINT PRIMARY KEY,
  name TEXT NOT NULL,
  sport_type TEXT NOT NULL,
  start_date TIMESTAMPTZ NOT NULL,
  start_date_local TEXT NOT NULL,
  distance_m NUMERIC NOT NULL,
  moving_time_sec INTEGER NOT NULL,
  elapsed_time_sec INTEGER NOT NULL,
  average_heartrate NUMERIC,
  average_speed NUMERIC,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS strava_links (
  session_id TEXT PRIMARY KEY REFERENCES sessions (id) ON DELETE CASCADE,
  activity_id BIGINT NOT NULL REFERENCES strava_activities (id) ON DELETE CASCADE,
  matched_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
