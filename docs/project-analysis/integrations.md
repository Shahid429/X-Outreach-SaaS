# External Integrations

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md).

## X (Twitter) API v2

Still the only third-party API integration, still via raw `fetch` (no SDK) — but now routed through a shared, rate-limit-aware client.

| Purpose | Endpoint | Called from |
|---|---|---|
| OAuth2 token exchange | `POST /2/oauth2/token` | `src/lib/x/oauth.ts` `exchangeCodeForToken` — **intentionally uses plain `fetch`, not `xApiFetch`** (single-use code; blind retry on an ambiguous 5xx risks double-consuming it) |
| OAuth2 token refresh | `POST /2/oauth2/token` (grant_type=refresh_token) | `src/lib/x/oauth.ts` `refreshAccessToken` (new) — safe to retry via `xApiFetch` since a refresh token isn't single-use |
| Get authenticated profile | `GET /2/users/me` | `src/lib/x/oauth.ts` `getXMe`, via `xApiFetch` |
| Username → user ID lookup | `GET /2/users/by/username/:username` | `src/lib/leads/resolve.ts`, via `xApiFetch` |
| Send a DM | `POST /2/dm_conversations/with/:id/messages` | `src/lib/campaign/processor.ts` `sendDm`, via `xApiFetch` |

### Rate limiting — now implemented (previously a documented gap)

`src/lib/x/client.ts` (`xApiFetch`):
- Tracks `x-rate-limit-remaining`/`x-rate-limit-reset` response headers; when a response indicates the limit is nearly exhausted, subsequent calls on the same warm instance pace themselves to wait until reset (best-effort, in-process only — not authoritative across serverless instances, which is an accepted limitation given the alternative would require a shared store per X app credential).
- Retries 429/5xx responses with capped exponential backoff (honoring `Retry-After` when present), up to 3 attempts.
- Used everywhere except the OAuth code exchange (documented exception above).

This replaces the old flat 1.2s sleep as the *pacing* mechanism for retries/backoff; the flat delay between sends within a campaign is now user-configurable via Settings (`sendPacingMs`, default 1200ms) as a separate, simpler pacing knob.

### Scopes

`users.read tweet.read dm.read dm.write offline.access` — `dm.read` is needed by X Chat; the app does not read incoming messages.

### Error handling

Unchanged: raw X API error bodies flow into `leads.failure_reason`/`messages.error`/`jobs.error` and are shown in the UI. `sendDm` now distinguishes:
- **403** → `XSendError("recipient_refused")` → `messages.status='blocked'` immediately, no retries burned.
- **401** → `DmUnauthorizedError` → one forced token refresh + retry before failing.
- anything else non-ok → generic error, retried up to 3 attempts (existing behavior).

### Encrypted X Chat

`src/lib/x/chat.ts`, using the "connected app" model. Per message:
1. Fetch both people's public keys. No sender keys, or this app missing from the sender's connected apps, pauses the campaign. No recipient keys falls back to a legacy DM.
2. Reuse the conversation's key if X returns a copy this app can open. Otherwise create a new one (`POST /2/chat/conversations/{id}/keys`).
3. Encrypt and send (`POST /2/chat/conversations/{id}/messages`). If X reports changed keys, recover and resend once.

Setup steps are in the [README](../../README.md#encrypted-x-chat).

### Token refresh — now implemented (previously a documented gap)

See [authentication.md](authentication.md). `refresh_token` is now actually used.

## Supabase

Unchanged role: Postgres only, via the service-role admin client (`src/lib/db/admin.ts`). **Supabase Auth is completely gone** — `@supabase/ssr` was removed as a dependency, along with `middleware.ts` and `src/lib/supabase/{server,browser,config}.ts`. Supabase Storage remains unused (no code references it).

## BullMQ + Redis — **removed**

The previously-documented "declared but unused" queue/worker path (`src/lib/queue/campaign-queue.ts`, `src/worker/campaign-worker.ts`, the `worker` npm script, `bullmq`/`ioredis` dependencies) has been deleted entirely. The in-process sender (`src/lib/campaign/processor.ts`, driven by Next.js `after()`) is the sole sending mechanism — this was a deliberate decision (see [CLAUDE.md](../../CLAUDE.md) point 3), not an oversight.

## Stripe / Billing, Google login, Admin dashboard

Still entirely absent — no dependency, no code, no tables. Unchanged from the previous version of this document; still explicitly out of scope.

## Vercel

Now has a concrete integration point: [vercel.json](../../vercel.json) defines a Cron job (`*/5 * * * *`) targeting `/api/cron/promote-scheduled`, which Vercel calls with an `Authorization: Bearer $CRON_SECRET` header (matching the env var name `CRON_SECRET` triggers Vercel's automatic header injection). No other Vercel-specific configuration exists.
