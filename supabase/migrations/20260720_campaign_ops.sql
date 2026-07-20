-- Campaign operations pass: permanent "stop", per-campaign send delay override,
-- and a lifecycle/manual-action activity log.

-- Widen campaigns.status to add a terminal "stopped" state, distinct from the
-- resumable "paused" state. Postgres auto-names inline CHECK constraints
-- "<table>_<column>_check" when no CONSTRAINT name is given, which is how
-- COMPLETE_SCHEMA.sql originally defined this column.
ALTER TABLE campaigns DROP CONSTRAINT IF EXISTS campaigns_status_check;
ALTER TABLE campaigns ADD CONSTRAINT campaigns_status_check
  CHECK (status IN ('draft', 'queued', 'running', 'paused', 'stopped', 'completed', 'failed'));

-- Widen jobs.status to add "cancelled", written when a Stop cancels remaining
-- pending/processing jobs for a campaign.
ALTER TABLE jobs DROP CONSTRAINT IF EXISTS jobs_status_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_status_check
  CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled'));

-- Optional per-campaign override of the user's global sendPacingMs setting.
-- NULL means "use the user's global default pacing".
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS send_delay_ms int;

-- Campaign activity log: lifecycle transitions (created/started/paused/
-- resumed/stopped/completed/scheduled/schedule-cancelled/duplicated) and
-- manual per-lead actions (manual send, manual retry). Deliberately NOT a
-- record of every automatic DM send/failure -- that's already fully covered
-- by the messages table; duplicating it here would double the write volume
-- of every campaign run for no new information.
CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  message text NOT NULL,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_activity_log_campaign_id_created_at
  ON activity_log(campaign_id, created_at DESC);
