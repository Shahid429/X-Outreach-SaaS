# HypeCraft Labs

Multi-tenant workspace for connecting user-authorized X (Twitter) accounts, importing leads, running DM campaigns (shared template or per-lead custom message), and tracking delivery through the official X API.

> For a deeper architectural/behavioral tour aimed at future contributors (and AI coding agents), see [CLAUDE.md](CLAUDE.md).

## Quick Start

```bash
npm install
cp .env.example .env.local   # fill in the values described below
npm run dev
# http://localhost:3000
```

## Tech Stack

- **Framework:** Next.js 15 (App Router), TypeScript (strict)
- **Frontend:** React 19, Tailwind CSS, recharts (analytics charts)
- **Backend:** Next.js Route Handlers
- **Database:** PostgreSQL via Supabase (`@supabase/supabase-js`, service-role client only — Supabase Auth is not used)
- **Auth:** Custom X OAuth 2.0 (Authorization Code + PKCE) with a signed session cookie — this is the only login mechanism
- **Validation:** Zod
- **Deployment:** Vercel, with a GitHub Actions workflow triggering scheduled-campaign promotion (see [Deployment](#deployment-vercel))

## Environment Variables

See [.env.example](.env.example). All are required unless noted:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (database only — no Supabase Auth) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key for the backend admin DB client |
| `NEXT_PUBLIC_X_CLIENT_ID` | X OAuth2 app client ID |
| `X_CLIENT_SECRET` | X OAuth2 app client secret |
| `X_REDIRECT_URI` | OAuth callback URL, e.g. `http://localhost:3000/api/x/callback` |
| `X_API_KEY` / `X_API_SECRET` / `X_BEARER_TOKEN` | Present for completeness; not currently read by any code path |
| `APP_SESSION_SECRET` | Signs the session cookie. Generate with `openssl rand -hex 32`. Must differ from `TOKEN_ENCRYPTION_KEY`. |
| `TOKEN_ENCRYPTION_KEY` | AES-256-GCM key for encrypting stored X access/refresh tokens. Generate with `openssl rand -hex 32`. |
| `CRON_SECRET` | Shared secret the scheduling workflow sends as `Authorization: Bearer …` to `/api/cron/promote-scheduled`. |
| `X_CHAT_APP_ID` / `X_CHAT_OWNER_USER_ID` / `X_CHAT_OWNER_KEY_VERSION` / `X_CHAT_OWNER_PRIVATE_KEYS` | Optional, all four together. Turn on encrypted X Chat (see [Encrypted X Chat](#encrypted-x-chat)). |
| `APP_PASSWORD` | Shared password gating the entire app (see [App Password Gate](#app-password-gate) below). |

`APP_SESSION_SECRET` and `TOKEN_ENCRYPTION_KEY` have no fallback — the app throws a clear startup error if either is missing, rather than silently deriving one secret from another.

## Encrypted X Chat

Without this setup the app sends legacy DMs only. X moves 1:1 chats to encrypted X Chat from 1 January 2027 when both people have it set up, and legacy DMs don't reach those chats.

The app acts as an X "connected app": it signs and encrypts with one key pair belonging to the X account that owns your X app. Your users' keys and passcodes are never requested or stored.

1. Apply `supabase/migrations/20261227_add_x_chat.sql` to your database. Do this first: with X Chat on, campaigns pause if the column is missing.
2. In the X app, open Chat with the account that owns your X app and create a passcode, if it doesn't have one.
3. Connect (or reconnect) that account on the X accounts page.
4. In your own terminal, run `npm run setup:x-chat -- <that account's username>`. It asks for your numeric app ID and the passcode, then writes four `X_CHAT_` values to `.env.local`. X locks the keys after too many wrong passcodes.
5. Add the same four values to your hosting environment and redeploy. Treat `X_CHAT_OWNER_PRIVATE_KEYS` like a password.
6. Reconnect every other account marked "Reconnect for X Chat". Each sending account also needs its own X Chat passcode created in the X app.
7. Send a test campaign between two accounts you own.

X only allows encrypted messages to people who follow the sending account or have chatted with it. Message requests to strangers are for X Enterprise apps.

## App Password Gate

The whole app (every page and API route except `/unlock`, `/api/unlock`, and the CRON_SECRET-gated cron endpoint) sits behind a single shared password, checked by `src/middleware.ts` before anything else runs.

- Set `APP_PASSWORD` to whatever value you want (e.g. `APP_PASSWORD=admin@123`) — in `.env.local` for development, or as a Vercel project environment variable for deployments. Changing it takes effect on the next request; no code change or redeploy of app logic is needed, just an env var update (a Vercel redeploy to pick up the new env var).
- Visiting any page without a valid, signed `app_gate` cookie redirects to `/unlock`, where the password is checked (rate-limited by IP) against `APP_PASSWORD` using a constant-time comparison. On success, a signed cookie (HMAC, keyed by `APP_SESSION_SECRET`, 30-day expiry) is set and the browser is sent on to the page it originally requested.
- This is a single shared secret for the whole app, not a per-user login — it's a deployment-level gate, separate from (and in front of) the X OAuth "connect account" flow described below.
- The password itself is never hardcoded anywhere in source — only ever read from `process.env.APP_PASSWORD` at request time.

## Database Setup

1. Create a Supabase project (or any Postgres instance reachable with the service-role key).
2. Run [supabase/COMPLETE_SCHEMA.sql](supabase/COMPLETE_SCHEMA.sql) in the SQL editor — it's idempotent and creates every table, index, and function this app needs.
3. Individual dated files in [supabase/migrations/](supabase/migrations/) document how the schema evolved; `COMPLETE_SCHEMA.sql` is the single source of truth for a fresh setup.

## Features

- **X account connection** — OAuth 2.0 Authorization Code Flow with PKCE (`users.read tweet.read dm.read dm.write offline.access`). Multiple accounts per user. Access tokens auto-refresh before expiry (and once, on an unexpected 401), re-encrypting and persisting the new token.
- **Account management** (`/dashboard/accounts`) — list connected accounts with token status (valid/expiring/expired/disconnected) and campaign count; disconnect an account (soft-disconnects: deactivates + scrubs stored credentials, but keeps message/job history intact for campaigns that used it).
- **Lead import** — CSV paste, either plain username/URL lists (template campaigns) or `username,custom_SMS` pairs (custom-message campaigns, 500 char cap per message). Each row is resolved against the X API (username → user ID, DM-reachability) before being marked usable.
- **Campaigns** — template (`{{username}}`/`{{display_name}}`) or per-lead custom message. Optional scheduling: set a future start time and the campaign sits in `queued` until the `/api/cron/promote-scheduled` trigger (every 5 minutes, see [Deployment](#deployment-vercel)) promotes it to `running`. Optional per-campaign delay between messages (overrides the account-wide pacing setting for that one campaign).
- **Campaign management** — delete a single campaign, bulk-delete a selection, or delete all; duplicate a campaign (clones its leads into a fresh draft, no send history); pause (resumable) and permanently stop (terminal — cancels remaining sends, cannot be resumed, only duplicated) a running/paused/queued campaign.
- **Campaign view** — per-lead manual "Send" and "Retry" actions, a "view X profile" link per lead, clear status/failure-reason display, search/filter/sort over the lead list, and CSV/JSON export of a campaign's results.
- **Activity log** — records campaign lifecycle events (created, started, scheduled, paused, resumed, stopped, completed, duplicated) and manual per-lead actions, shown on the campaign detail page.
- **Sending** — an in-process job loop (`src/lib/campaign/processor.ts`) triggered via Next.js `after()`, not a separate worker/queue. Configurable pacing between sends (per-campaign override, or an account-wide default in Settings). Detects X's "recipient can't be DMed" response and records it as `blocked` (distinct from a transient `failed`), and a rate-limited (429) response is surfaced with a clear, human-readable message. **No automatic retry of a failed send** — a failure is terminal until the user explicitly clicks Retry on that lead; this keeps sending predictable and avoids silent retry loops.
- **Analytics** (`/dashboard/analytics`) — aggregate counts, a 30-day sent/failed/blocked chart, and recent activity.
- **Settings** (`/dashboard/settings`) — default sender account, DM send pacing, default schedule delay for new campaigns.
- **Rate limiting** — Postgres-backed fixed-window limiter (`rate_limit_hits` table) applied to every mutating route (including manual per-lead send/retry) and to OAuth start/callback and the app password check (by IP). Outbound calls to `api.x.com` go through a shared client that paces around X's rate-limit headers and retries 429/5xx with backoff — this is separate from, and does not reintroduce, the automatic per-lead retry described above.

## What this app deliberately does *not* have

- **Reply tracking.** Removed — it never worked (the old `conversations` table was only ever written on outbound sends, never inbound replies).
- **Admin dashboard, audit logs, billing/Stripe, team workspaces.** Never built; not part of this codebase.
- **Email/password or Google login.** X OAuth is the only way in — there is no separate "login" step. Signing in *is* connecting your X account.
- **A separate BullMQ/Redis worker.** One existed early on but was never wired up (nothing ever enqueued a job); it was removed in favor of the in-process sender described above.

## API Overview

Every route sits behind the app password gate (middleware-level) except `/unlock`, `/api/unlock`, and `/api/cron/*`. Beyond that, all routes below also require a valid X session cookie except `/api/health`, `/api/x/auth/start`, `/api/x/callback`, `/api/unlock`, and `/api/cron/promote-scheduled` (secured by `CRON_SECRET` instead).

**App gate** — `POST /api/unlock`

**Auth** — `GET /api/x/auth/start`, `GET /api/x/callback`, `POST /api/x/logout`, `GET /api/auth/me`

**X Accounts** — `GET/POST /api/x/accounts`, `DELETE /api/x/accounts/:id` (also used to reconnect — connecting the same X account reactivates its existing row)

**Leads** — `GET/POST /api/leads`, `DELETE /api/leads/:id`, `POST /api/leads/import`, `POST /api/leads/import-custom`

**Campaigns** — `GET/POST /api/campaigns`, `GET/PATCH/DELETE /api/campaigns/:id`, `POST /api/campaigns/bulk-delete`, `POST /api/campaigns/:id/{start,pause,resume,stop,duplicate}`, `GET /api/campaigns/:id/leads`, `GET /api/campaigns/:id/messages`, `GET /api/campaigns/:id/activity`, `GET /api/campaigns/:id/export?format=csv|json`

**Per-lead actions** — `POST /api/campaigns/:id/leads/:leadId/{send,retry}`

**Messages** — `GET /api/messages`, `GET /api/messages/:id`

**Analytics** — `GET /api/analytics`, `GET /api/analytics/timeseries`

**Settings** — `GET/PATCH /api/settings`

**Ops** — `GET /api/health`, `GET /api/cron/promote-scheduled` (external cron trigger only, see below)

## Deployment (Vercel)

```bash
npm i -g vercel
vercel --prod
```

- Set all env vars above in the Vercel project settings.
- Update `X_REDIRECT_URI` to your production callback URL and register it with your X app.
- **Scheduled campaign promotion:** Vercel's Hobby plan only allows cron jobs to run once per day, so `vercel.json` does not declare a cron. Instead, [.github/workflows/promote-scheduled.yml](.github/workflows/promote-scheduled.yml) hits `GET /api/cron/promote-scheduled` every 5 minutes via GitHub Actions. In the GitHub repo settings, set:
  - Repository variable `APP_BASE_URL` — your deployed origin, e.g. `https://your-project.vercel.app` (no trailing slash).
  - Repository secret `CRON_SECRET` — must match the `CRON_SECRET` env var set in Vercel.

  If you're on Vercel Pro, you can instead restore the `crons` block in `vercel.json` (`{ "path": "/api/cron/promote-scheduled", "schedule": "*/5 * * * *" }`) and delete the GitHub Actions workflow — Vercel Cron sends the same `Authorization: Bearer $CRON_SECRET` header automatically.

## Known Limitations

- Real-time UI updates are short-interval polling (8–15s), not push (no WebSocket/Realtime channel).
- The in-process sender runs inside a single Next.js route handler's `after()` callback — very large campaigns are bounded by the platform's function execution limits; `/resume` resets any jobs stuck `processing` back to `pending` to recover from an interrupted run.
- CSV imports are capped at 200 rows per request (each row is a live, sequential X API call).

## Security Notes

- Tokens are encrypted at rest (AES-256-GCM) and never sent to the frontend; all X API calls happen server-side.
- Every tenant-scoped query filters by the authenticated `user_id` — enforced at the application layer (there is no Postgres Row Level Security; every query goes through the Supabase service-role client, which would bypass RLS regardless).
- CSRF: mitigated via `sameSite: lax` on all session/OAuth cookies plus the absence of state-changing `GET` routes (aside from the CRON_SECRET-gated cron endpoint) — no separate CSRF token scheme is used.
- The app password gate (`src/middleware.ts`, `src/lib/security/app-gate.ts`) compares the submitted password to `APP_PASSWORD` in constant time, rate-limits attempts by IP, and signs its cookie with an HMAC — implemented with the Web Crypto API (`crypto.subtle`) so it runs unmodified in the standard Edge middleware runtime.
