-- Postgres-backed rate limiting: a fixed-window counter table plus an atomic
-- upsert-and-increment RPC (ON CONFLICT ... DO UPDATE ... RETURNING is atomic in
-- Postgres, so concurrent requests can't race past the limit).
CREATE TABLE IF NOT EXISTS rate_limit_hits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count int NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_window_start ON rate_limit_hits(window_start);

CREATE OR REPLACE FUNCTION rate_limit_hit(p_key text, p_window_start timestamptz)
RETURNS int
LANGUAGE sql
AS $$
  INSERT INTO rate_limit_hits (key, window_start, count)
  VALUES (p_key, p_window_start, 1)
  ON CONFLICT (key, window_start)
  DO UPDATE SET count = rate_limit_hits.count + 1
  RETURNING count;
$$;

-- Note: this table grows unbounded over time (one row per key per window that was
-- ever hit). Old windows are useless once they've elapsed - operators should add a
-- periodic cleanup (e.g. `DELETE FROM rate_limit_hits WHERE window_start < now() - interval '1 day'`)
-- via a scheduled job. Not wired up automatically as part of this migration.
