# Database

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md).

Source of truth: [supabase/COMPLETE_SCHEMA.sql](../../supabase/COMPLETE_SCHEMA.sql), plus dated migrations in [supabase/migrations/](../../supabase/migrations/) documenting how it evolved:
- `20260613_add_custom_message_campaign_support.sql` — `campaign_type`, `custom_sms`
- `20260719_drop_conversations_reply_tracking.sql` — drops `conversations` (reply tracking removed)
- `20260720_add_rate_limiting.sql` — `rate_limit_hits` table + `rate_limit_hit()` function
- `20260720_add_user_settings.sql` — `user_settings` table
- `20260720_campaign_ops.sql` — adds `stopped` to `campaigns.status` and `cancelled` to `jobs.status`, adds `campaigns.send_delay_ms`, adds the `activity_log` table

## Tables

### `users`, `x_accounts`, `campaigns`, `leads`, `jobs`, `messages`

Unchanged in shape from the previous version of this document, with these updates:
- `x_accounts.token_expires_at` **is now actually set** (previously always `null`) — populated from the OAuth token response's `expires_in` on connect, and refreshed by `src/lib/x/account-store.ts` whenever the token is proactively or force-refreshed.
- `campaigns.status = 'queued'` **is now actually used** — set by `POST /api/campaigns/:id/start` when `schedule_at` is in the future, cleared by the cron promoter or by cancelling back to `draft` via `PATCH`.
- `campaigns.status = 'stopped'` (new) — terminal, set by `POST /api/campaigns/:id/stop`. Distinct from `'paused'`: a stopped campaign cannot be resumed, only duplicated.
- `campaigns.send_delay_ms` (new, nullable) — per-campaign override of the user's global `sendPacingMs` setting; `NULL` means "use the global default."
- `jobs.status = 'cancelled'` (new) — written for any `pending`/`processing` job when its campaign is stopped.
- `messages.status = 'blocked'` **is now actually used** — written when X's DM-send API returns 403 (recipient not reachable), instead of being folded into a generic `'failed'`.
- `leads.status` filtering fixed: `POST /api/campaigns/:id/start` (via `startCampaignNow`) now requires `status='resolved'` (not just a truthy `x_user_id`) before creating a job — a lead marked `'failed'` (X reported it as DM-unreachable) can no longer slip through and get a job created.
- **Automatic retry removed:** `jobs`/`messages` no longer get a second automatic attempt after a failure (previously up to 3, tracked via `jobs.attempts`). A failed job goes straight to `status='failed'`; a subsequent attempt only happens if the user explicitly calls the manual retry route, which reuses the same row.

### `conversations` — **removed**

Reply tracking never worked (the table was only ever written to on outbound sends, never inbound replies) and has been removed entirely: the table is dropped, the `dm.read` OAuth scope was dropped with it (X Chat has since brought the scope back, for key sharing only), and all `has_reply`/`repliesTracked`/reply-rate UI and API fields are gone.

### `rate_limit_hits` (new)

```sql
CREATE TABLE rate_limit_hits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count int NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);
```

Backs `src/lib/security/rate-limit.ts`. `key` is typically `"<route>:<userId>"` or `"<route>:<ip>"`; `window_start` is the fixed-window bucket start. The atomic upsert-and-increment is done via the `rate_limit_hit(p_key, p_window_start)` SQL function (`INSERT ... ON CONFLICT ... DO UPDATE ... RETURNING count`), so concurrent serverless invocations can't race past the limit. **Known gap, documented in the migration file:** this table grows unbounded — no automatic cleanup of expired windows is wired up yet (see [improvement-ideas.md](improvement-ideas.md)).

### `activity_log` (new)

```sql
CREATE TABLE activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  message text NOT NULL,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
```

Written by `src/lib/campaign/activity-log.ts` (`logActivity`) on campaign lifecycle transitions (created/started/scheduled/schedule-cancelled/paused/resumed/stopped/completed/duplicated) and manual per-lead actions (manual send, manual retry). Deliberately **not** written per automatic DM send/failure — that would double the write volume of every campaign run and duplicate what the `messages` table already records. Best-effort: a logging failure is caught and logged, never allowed to fail the action that triggered it.

### `user_settings` (new)

```sql
CREATE TABLE user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

One row per user, jsonb blob so new preference keys don't need a migration. Current keys (typed in `src/lib/settings/user-settings.ts`): `defaultSenderAccountId`, `sendPacingMs`, `defaultScheduleDelayMinutes`.

## Entity relationships

Unchanged from the previous version — see the diagram there. `rate_limit_hits` is standalone (no FKs, keyed by an arbitrary string). `user_settings` has a 1:1 relationship with `users`.

## Row Level Security — status unchanged, now documented as an accepted tradeoff

**Still no RLS on any table**, and this is now explicitly called out (in [architecture.md](architecture.md), [authentication.md](authentication.md), and the README) as a deliberate, understood design choice rather than a gap the README falsely claimed was covered: every query goes through the Supabase **service-role** client, which bypasses RLS regardless of whether policies exist, and tenant isolation is enforced by every route filtering `.eq("user_id", ...)`. The README's earlier claim that RLS was in place has been corrected.
