# Data Flow

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md).

## 1. Sign-in (X OAuth 2.0 + PKCE)

```
Browser              Route Handler                          External / DB
──────               ─────────────                          ─────────────
GET /login
  click "Continue with X"
                     GET /api/x/auth/start
                       - rate-limited by IP (RATE_LIMITS.OAUTH)
                       - generate state, PKCE verifier/challenge
                       - set 3 short-lived httpOnly cookies
                       - 302 → x.com/i/oauth2/authorize
  (user authorizes on x.com)
                     GET /api/x/callback
                       - rate-limited by IP
                       - validate state === cookie, code+verifier present
                       - exchangeCodeForToken()             → POST api.x.com/2/oauth2/token
                       - getXMe(accessToken)                → GET  api.x.com/2/users/me (via xApiFetch)
                       - upsertUserAndXAccount(...)          → INSERT/UPDATE users, x_accounts
                                                                (tokens AES-256-GCM encrypted,
                                                                 token_expires_at recorded from expires_in)
                       - encodeXSession({...}) → HMAC-signed, base64url cookie "x_session"
                       - 302 → /dashboard/accounts
```

Every subsequent request authenticates by decoding+verifying the `x_session` cookie in `getXAuthContext()`.

## 2. Connecting an additional X account

Same as before: `POST /api/x/accounts` returns `{ connectUrl: "/api/x/auth/start" }`; the callback links the new X account to the existing `users` row via `existingSession.userId` when a session is already present.

## 3. Disconnecting an account

```
Browser (Accounts page) → DELETE /api/x/accounts/:id
  - ownership-checked, rate-limited
  - soft-disconnect: is_active=false, access_token_enc scrubbed, refresh_token_enc=null
  - jobs/messages history is preserved (hard-delete would CASCADE and destroy it)
  - campaigns referencing this account as sender_account_id keep the reference but
    can no longer start/send through it (every send path checks is_active=true)
```

## 4. Lead import

```
POST /api/leads/import          (template campaigns)
POST /api/leads/import-custom   (custom-message campaigns — exact-header-match "custom_SMS" column, 500 char cap)

  1. auth check, rate-limited (RATE_LIMITS.CSV_IMPORT)
  2. Zod-validated body; rejected above MAX_ROWS (200) with a clear error
  3. sender = getImportSender(userId, campaignId) — checks the campaign is the user's, then uses its sender; returns a refreshed, valid token
  4. parse csvText (URL heuristic / Papa.parse with or without headers)
  5. for each row (sequentially): resolveLeadByUsername() via xApiFetch (rate-limit aware)
  6. INSERT INTO leads (status = resolved|failed based on receives_your_dm / receives_your_chat;
     chat_type is saved when X Chat is on)
```

## 5. Campaign creation → (optional) scheduling → send

```
Browser (CreateCampaignForm)
  1. POST /api/campaigns   { name, campaignType, messageTemplate, senderAccountId, scheduleAt? }
       - Zod-validated (createCampaignSchema)
       - defaultSenderAccountId / defaultScheduleDelayMinutes from Settings pre-fill the form
       - INSERT campaigns (status='draft')
  2. POST /api/leads/import[-custom]   { csvText, campaignId }

User clicks "Start" (or "Start now" on a queued campaign)
  POST /api/campaigns/:id/start
    - validates sender is configured + active, leads exist and at least one is resolved
    - if schedule_at is set in the future AND campaign isn't already 'queued':
        UPDATE campaigns SET status='queued'; respond with the scheduled time; STOP
    - else: startCampaignNow(campaignId, userId, senderAccountId)   [src/lib/campaign/lifecycle.ts]
        - batch-diffs resolved leads against existing jobs/messages (no N+1)
        - creates/resets jobs as needed
        - UPDATE campaigns SET status='running'
        - after(() => processCampaignJobs(campaignId, userId))

Vercel Cron (every 5 min) → GET /api/cron/promote-scheduled (CRON_SECRET-gated)
  - SELECT campaigns WHERE status='queued' AND schedule_at <= now()
  - startCampaignNow(...) for each due campaign

processCampaignJobs(campaignId, userId)   [src/lib/campaign/processor.ts]
  loop:
    - re-fetch campaign.status; break if not 'running' (handles pause)
    - SELECT next job WHERE status='pending' ORDER BY created_at LIMIT 1
    - if none → UPDATE campaigns SET status='completed'; stop
    - optimistic-lock: UPDATE jobs SET status='processing' WHERE id=? AND status='pending'
    - load lead + verify sender x_account is_active
    - guard: lead.x_user_id + status='resolved'; message must not already exist
    - accessToken = getValidAccessToken(...)  — refreshes if expiring soon
    - render message: template {{username}}/{{display_name}} OR lead.custom_sms
    - sendDm() via xApiFetch (paced/retried around X's rate-limit headers)
        - 403 → XSendError("recipient_refused") → messages.status='blocked' immediately, no retry burn
        - 401 → DmUnauthorizedError → forceRefreshAccessToken() once, retry the send
        - other non-ok → generic error, retried up to 3 attempts total
    - on success: INSERT messages(status='sent'), UPDATE jobs(status='sent')
    - sleep sendPacingMs (per-user Settings value, default 1200ms) between sends
```

`POST /api/campaigns/:id/pause` flips status to `'paused'`; the running loop notices on its next iteration and exits. `POST /api/campaigns/:id/resume` resets any `jobs` stuck in `'processing'` back to `'pending'` (recovery from an interrupted run), flips status to `'running'`, and re-fires `processCampaignJobs`.

## 6. Dashboard read paths (still polling, not push)

| Surface | Endpoint | Poll interval |
|---|---|---|
| Campaign list | `GET /api/campaigns` | on load / manual refresh; now returns `lead_count`/`sent_count`/`failed_count` per campaign (fixed — see below) |
| Campaign detail — per-lead table | `GET /api/campaigns/:id/leads` | every 8s |
| Campaign detail — message history | `GET /api/campaigns/:id/messages` | every 15s |
| Analytics page | `GET /api/analytics`, `GET /api/analytics/timeseries`, `GET /api/messages` | on load only |
| Dashboard metrics | server-rendered on each page load | n/a |

No WebSocket/SSE/Supabase Realtime — all "live" UI is short-interval polling, consistent with the stated limitation in the README.

## 7. Analytics

`GET /api/analytics` returns aggregate counts (accounts, campaigns, leads, jobs, messages sent/failed). `GET /api/analytics/timeseries` returns a 30-day daily sent/failed/blocked series (zero-filled for days with no activity). Both are now actually consumed — by the real Analytics page (`src/app/dashboard/analytics/page.tsx`), which previously didn't exist.

## 8. Fixed: campaign list counts

`GET /api/campaigns` now batch-fetches lead counts and message-status counts per campaign (two queries total, not N+1) and returns `lead_count`/`sent_count`/`failed_count` on every campaign row — the campaigns list UI's columns are no longer permanently zero.
