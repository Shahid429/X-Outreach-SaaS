# API Overview

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md).

Every request first passes through `src/middleware.ts`, an app-wide password gate — everything below is *also* behind that, except `/unlock`, `/api/unlock`, and `/api/cron/*`, which the gate's matcher excludes. Beyond that, all routes require a valid `x_session` cookie except `/api/health`, `/api/x/auth/start`, `/api/x/callback`, `/api/unlock` (rate-limited by IP instead), and `/api/cron/promote-scheduled` (secured by `CRON_SECRET` instead). Every mutating route (`POST`/`PATCH`/`DELETE`) is rate-limited (`src/lib/security/rate-limit.ts`); body-parsing routes validate with Zod (`src/lib/validation/*`). Error responses follow `{ error: string, code?: string, details?: unknown }` (`src/lib/http/api-error.ts`) — raw DB/API error text is never returned, only logged server-side.

## App gate (new)

| Method | Path | Purpose | Notes |
|---|---|---|---|
| POST | `/api/unlock` | Verify `APP_PASSWORD`, set the signed `app_gate` cookie | IP rate-limited (`APP_UNLOCK`). Constant-time password comparison. |

## Auth & session

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/x/auth/start` | Begin X OAuth2 PKCE flow | IP rate-limited. Also the "reconnect" entry point for a disconnected account. |
| GET | `/api/x/callback` | OAuth callback | IP rate-limited; captures `expires_in` for token refresh scheduling. |
| POST | `/api/x/logout` | Sign out | |
| GET | `/api/auth/me` | Current identity | |
| GET | `/api/health` | Liveness check | No auth required. |

## X accounts

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/x/accounts` | List connected accounts | Now includes `token_status` (valid/expiring/expired/disconnected) and `campaign_count` per account. |
| POST | `/api/x/accounts` | "Connect another account" | Returns `{ connectUrl: "/api/x/auth/start" }`. |
| DELETE | `/api/x/accounts/:id` | **Disconnect an account** (new) | Soft-disconnect: deactivates + scrubs credentials, preserves message/job history. Rate-limited. |

## Leads

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/leads` | List leads | |
| POST | `/api/leads` | Create one lead | Zod-validated. |
| DELETE | `/api/leads/:id` | Delete a lead | Rate-limited. |
| POST | `/api/leads/import` | Bulk import (template campaigns) | Zod-validated, capped at 200 rows/request, rate-limited (`CSV_IMPORT`). |
| POST | `/api/leads/import-custom` | Bulk import w/ per-lead message | Only exact header spellings accepted for the message column (fuzzy `.includes()` fallback removed); capped at 200 rows/request. |

## Campaigns

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/campaigns` | List campaigns | **Fixed:** now returns `lead_count`/`sent_count`/`failed_count` per campaign (previously always 0). |
| POST | `/api/campaigns` | Create a campaign | Zod-validated; `scheduleAt`, `sendDelayMs` accepted. Logs `campaign_created`. |
| GET | `/api/campaigns/:id` | Get one campaign | |
| PATCH | `/api/campaigns/:id` | Partial update | Zod-validated; `status` checked against the enum before writing. Accepts `sendDelayMs`. Logs `campaign_schedule_cancelled` when used to cancel a scheduled campaign back to `draft` (its only current UI use). |
| DELETE | `/api/campaigns/:id` | Delete a campaign | |
| POST | `/api/campaigns/bulk-delete` (new) | Delete a set of campaigns | Body `{ ids: string[] }` (max 100), ownership-filtered. Also backs "Delete all" (frontend selects every id and calls this). |
| POST | `/api/campaigns/:id/start` | Start sending (or schedule) | If `schedule_at` is future and not already `queued`, sets `status='queued'` instead of sending; otherwise delegates to `startCampaignNow()`. Rate-limited (`CAMPAIGN_SEND`, stricter than default). Job-existence checks are now batched (two queries), not per-lead. Logs `campaign_started`/`campaign_scheduled`. |
| POST | `/api/campaigns/:id/pause` | Pause (resumable) | Logs `campaign_paused`. |
| POST | `/api/campaigns/:id/resume` | Resume | Resets stuck `processing` jobs, re-fires the sender. Rate-limited (`CAMPAIGN_SEND`). Logs `campaign_resumed`. |
| POST | `/api/campaigns/:id/stop` (new) | **Permanently** stop a campaign | Only from `running`/`paused`/`queued`. Cancels remaining `pending`/`processing` jobs to `cancelled`, sets `status='stopped'` (terminal — no resume path, only duplicate). Logs `campaign_stopped`. |
| POST | `/api/campaigns/:id/duplicate` (new) | Clone a campaign | Clones the campaign row and its leads (not jobs/messages) into a fresh `draft`. Logs `campaign_duplicated`. |
| GET | `/api/campaigns/:id/leads` | Per-lead delivery status | Backed by a shared function (`getCampaignLeadsWithStatus` in `src/lib/campaign/queries.ts`), also reused by the export route. |
| GET | `/api/campaigns/:id/messages` | Message history | |
| GET | `/api/campaigns/:id/activity` (new) | Campaign activity log | Last 100 `activity_log` rows, newest first. |
| GET | `/api/campaigns/:id/export` (new) | Export campaign results | `?format=csv` (default) or `?format=json`; reuses `getCampaignLeadsWithStatus`, sets `Content-Disposition: attachment`. |
| POST | `/api/campaigns/:id/leads/:leadId/send` (new) | Manually send to one lead | Requires the lead resolved and not already sent. Rate-limited (`MANUAL_SEND`). Logs `lead_manual_send`. |
| POST | `/api/campaigns/:id/leads/:leadId/retry` (new) | Manually retry one lead | Requires the lead's latest message be `failed`/`blocked`. Same single-attempt send path as automatic sending (`attemptSendForJob` in `processor.ts`) — no automatic retry exists elsewhere. Rate-limited (`MANUAL_SEND`). Logs `lead_manual_retry`. |

**Removed:** `GET /api/campaigns/:id/status` — confirmed unused by any frontend call; deleted.

## Messages

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/messages` | All messages for the user (last 250) |
| GET | `/api/messages/:id` | Single message |

## Analytics

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/analytics` | Aggregate dashboard metrics | `repliesTracked` field removed along with reply tracking. Now actually consumed, by the real Analytics page. |
| GET | `/api/analytics/timeseries` | 30-day daily sent/failed/blocked series | New. |

## Settings (new)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/settings` | Get per-user settings (defaults if none saved yet) |
| PATCH | `/api/settings` | Update: `defaultSenderAccountId`, `sendPacingMs`, `defaultScheduleDelayMinutes` |

## Ops

| Method | Path | Purpose | Notes |
|---|---|---|---|
| GET | `/api/cron/promote-scheduled` | Promote due `queued` campaigns to `running` | New. Triggered by Vercel Cron (`vercel.json`); secured by comparing `Authorization: Bearer $CRON_SECRET`. |

## Cross-cutting notes

- README's documented API surface now matches the actual routes (the earlier version listed `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, and `DELETE /api/x/accounts/:id` — the first three never existed and still don't; the fourth is now implemented).
- Every route's error responses were swept to stop forwarding raw Postgres/Supabase error text to the client (previously several routes did `Response.json({ error: error.message }, { status: 500 })` directly).
