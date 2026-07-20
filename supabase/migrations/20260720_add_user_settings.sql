-- Per-user preferences (default sender account, DM send pacing, default schedule
-- delay for new campaigns). Stored as jsonb so new preference keys don't require
-- a schema migration every time.
CREATE TABLE IF NOT EXISTS user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
