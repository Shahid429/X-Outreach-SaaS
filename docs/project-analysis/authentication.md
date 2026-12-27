# Authentication

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md). The previous version of this document described a confusing dual-auth-system state (Supabase Auth scaffolding checked alongside the real X-OAuth session). That scaffolding has been removed entirely.

## Summary

There are now two independent layers, checked in this order:

1. **App-wide password gate** (new) — `src/middleware.ts` requires a signed `app_gate` cookie before any page or API route is reachable, except `/unlock`, `/api/unlock`, and `/api/cron/*`. This is a single shared secret (`APP_PASSWORD`) for the whole deployment, not per-user identity — see the dedicated section below.
2. **X OAuth 2.0** — every route and protected page beyond the gate checks `getXAuthContext()` (a signed `x_session` cookie). There is no Supabase Auth, no email/password, no Google login, and no dual-checking of two different session sources — signing in *is* connecting an X account.

## App-wide password gate (new)

`src/lib/security/app-gate.ts` + `src/middleware.ts`:
- `APP_PASSWORD` is a required env var (throws a clear error if unset, same pattern as `APP_SESSION_SECRET`/`TOKEN_ENCRYPTION_KEY`). Compared against a submitted password with a constant-time string comparison (`timingSafeEqualStr` — hand-rolled since the Edge runtime has no `crypto.timingSafeEqual`).
- On success, `POST /api/unlock` sets a signed `app_gate` cookie: HMAC-SHA256 over a fixed marker string, keyed by `APP_SESSION_SECRET` (reused — this is a distinct cookie/payload namespace, so it can't be replayed as an `x_session` cookie), 30-day expiry, httpOnly, `sameSite: lax`.
- **Implemented with the Web Crypto API (`crypto.subtle`), not `node:crypto`.** Next.js Middleware runs in the Edge runtime by default, which does not have `node:crypto` available; Web Crypto works in both the Edge runtime and ordinary Node API routes, so the same module (`app-gate.ts`) is shared by `middleware.ts` and `api/unlock/route.ts` without needing two implementations or an experimental Node-middleware-runtime flag.
- `middleware.ts` **must live at `src/middleware.ts`**, not the repo root — this project uses the `src/` directory convention, and Next.js silently ignores a root-level `middleware.ts` in that setup (confirmed during implementation: the build produced an empty `middleware-manifest.json` until the file was moved into `src/`).
- `/api/unlock` is IP-rate-limited (`RATE_LIMITS.APP_UNLOCK`, 10/10min) to slow down brute-force attempts.

## X OAuth 2.0 flow

Unchanged in shape from before:
1. `GET /api/x/auth/start` generates `state` + PKCE verifier/challenge (S256), stores them in short-lived httpOnly cookies, redirects to X's authorize endpoint with scopes `users.read tweet.read dm.read dm.write offline.access` (`dm.read` is required by X Chat; accounts connected before it was added show "Reconnect for X Chat").
2. `GET /api/x/callback` validates `state`, exchanges the code, fetches the profile, upserts `users`/`x_accounts` (now also recording `token_expires_at` from the token response's `expires_in`), signs the `x_session` cookie (7-day TTL).
3. `getXAuthContext()` decodes+verifies the cookie on every request.

Both OAuth routes are now IP-rate-limited (`RATE_LIMITS.OAUTH`).

## Token refresh (new — previously a documented gap)

`src/lib/x/account-store.ts`:
- `getValidAccessToken(accountId, userId)` / `getSenderAccount(userId, accountId?)` check `token_expires_at` and proactively refresh (with a 60s margin) before returning a token, re-encrypting and persisting the new access/refresh token pair.
- `forceRefreshAccessToken(accountId, userId)` bypasses the expiry check — used by the sender (`processor.ts`) to recover once from an unexpected 401 mid-send.
- If the refresh token itself is rejected (revoked/invalid), the account is marked `is_active=false` rather than retried forever — surfaced in the Accounts page as "Disconnected" / a non-`valid` token status.

This closes the gap where access tokens would silently expire with no recovery path.

## Secret management — fallback chains removed (previously a documented gap)

`APP_SESSION_SECRET` (session signing, `src/lib/x/session.ts`) and `TOKEN_ENCRYPTION_KEY` (token-at-rest encryption, `src/lib/security/token-crypto.ts`) are now each **required independently** — both throw a clear startup error if unset, and neither falls back to the other or to `SUPABASE_SERVICE_ROLE_KEY`/`X_CLIENT_SECRET`. Both are documented in `.env.example` with generation instructions (`openssl rand -hex 32`).

## Token storage

Unchanged: AES-256-GCM, random 12-byte IV per encryption, `iv.tag.ciphertext` joined and base64url-encoded — a sound construction, now keyed by a secret with no ambiguity about where it comes from.

## Account disconnect (new)

`DELETE /api/x/accounts/:id` performs a **soft** disconnect: `is_active=false`, `access_token_enc` scrubbed to an encrypted empty string, `refresh_token_enc=null`. A hard delete was deliberately avoided — `jobs`/`messages` reference `sender_account_id` with `ON DELETE CASCADE`, so hard-deleting the account row would have silently destroyed delivery history for every campaign ever sent through it. **Reconnecting** a disconnected account uses the same `/api/x/auth/start` flow as a first-time connect — `upsertUserAndXAccount` upserts on `(user_id, x_user_id)`, so it finds and reactivates the existing row rather than creating a duplicate. The Accounts page now shows an explicit "Reconnect" button/link on disconnected rows (rather than relying on the user to notice the generic top-of-page "Connect account" link also handles reconnection).

## Authorization (per-request ownership checks)

Unchanged: no role system, ownership-only via `.eq("user_id", auth.userId)` on every tenant-scoped query, applied consistently — this remains a **convention enforced by every route**, not a database-level guarantee (see the RLS note below and in [database.md](database.md)).

## Row Level Security — unchanged, now consistently documented as accepted

Still no RLS on any table. This is no longer mis-described anywhere (README previously claimed RLS was in place; that claim has been corrected). All server-side data access uses the Supabase **service-role** key, which bypasses RLS regardless. Tenant isolation is 100% dependent on every handler including the ownership filter — this remains the largest structural "trust the code" surface in the app, called out explicitly in [CLAUDE.md](../../CLAUDE.md) point 2 for anyone adding a new route.

## What's solid

Everything from the previous version of this document still holds (PKCE S256, `state` CSRF check, httpOnly/`sameSite=lax` cookies, authenticated encryption, constant-time HMAC comparison), plus:
- Rate limiting on the OAuth endpoints and every mutating route.
- No more secret-sharing between session signing and token encryption.
- A real, working token-refresh path instead of a silent expiry.
