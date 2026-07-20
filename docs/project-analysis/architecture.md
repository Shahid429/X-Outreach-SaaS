# Architecture

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md). The earlier version of this document described two competing DM-send implementations and a Supabase-Auth-shaped dead end; both are resolved below.

## High-level shape

This is a **single Next.js application** (App Router) that serves both the frontend (React Server + Client Components) and the backend (Route Handlers under `src/app/api`). There is no separate backend service and no separate worker process.

```
                 ┌─────────────────────────────┐
   Browser  ───▶ │ Next.js App Router (Vercel)  │
                 │  - RSC pages (src/app/**)    │
                 │  - Client components         │
                 │  - Route Handlers (api/**)   │
                 └──────────────┬───────────────┘
                                │  service-role client
                                ▼
                 ┌─────────────────────────────┐
                 │ Supabase Postgres             │
                 │  users, x_accounts, campaigns,│
                 │  leads, jobs, messages,       │
                 │  rate_limit_hits, user_settings│
                 └──────────────┬───────────────┘
                                │
                                ▼
                 ┌─────────────────────────────┐
                 │ X (Twitter) API v2             │
                 │  OAuth2 (+refresh), user lookup,│
                 │  DM send — via xApiFetch        │
                 └─────────────────────────────┘

   ┌─────────────────────────────┐
   │ Vercel Cron (every 5 min)     │──▶ GET /api/cron/promote-scheduled ──▶ startCampaignNow()
   │ (vercel.json, CRON_SECRET)   │
   └─────────────────────────────┘
```

## Layering inside the Next.js app

| Layer | Location | Responsibility |
|---|---|---|
| Presentation | `src/app/**/page.tsx`, client components, `src/components/**` | Server components fetch initial data; client components poll REST endpoints for live updates (8s/15s intervals — see [data-flow.md](data-flow.md)). |
| API / route handlers | `src/app/api/**/route.ts` | Auth check → rate limit (mutating routes) → Zod validation (body-parsing routes) → Supabase admin query → standardized JSON response. |
| Auth | `src/lib/auth/x-auth-context.ts`, `src/lib/x/{oauth,session,account-store}.ts` | Resolves a signed cookie into `{ userId, xUserId, username }`. The **sole** authorization mechanism — there is no Supabase Auth. |
| Domain/business logic | `src/lib/campaign/*`, `src/lib/leads/resolve.ts`, `src/lib/x/account-store.ts`, `src/lib/settings/user-settings.ts` | Template rendering, DM-sending loop, campaign lifecycle/scheduling, X username resolution, token refresh, per-user settings. |
| Validation | `src/lib/validation/*` | Zod schemas for request bodies. |
| Rate limiting | `src/lib/security/rate-limit.ts` | Postgres-backed fixed-window limiter applied to every mutating route. |
| Data access | `src/lib/db/admin.ts` (Supabase service-role client) | Every route/lib function calls `getAdminClient()` directly — no repository abstraction beyond `src/lib/campaign/queries.ts` for the one join that's reused. |
| Security primitives | `src/lib/security/token-crypto.ts` | AES-256-GCM encryption for OAuth tokens at rest; requires `TOKEN_ENCRYPTION_KEY` explicitly (no fallback). |
| Logging | `src/lib/logging/logger.ts` | Leveled logger used by all server-side code. |
| Error responses | `src/lib/http/api-error.ts` | `apiError()`/`UNAUTHORIZED()`/`validationErrorResponse()` — consistent `{ error, code?, details? }` shape; raw DB/API error text is logged server-side, never returned to the client. |

## The one sending path

`POST /api/campaigns/:id/start` (and the cron promoter, and `/resume`) all funnel through `src/lib/campaign/lifecycle.ts`'s `startCampaignNow(campaignId, userId, senderAccountId)`, which:
1. Fetches resolved leads, batch-diffs them against existing `jobs`/`messages` (no N+1 per-lead queries),
2. Creates/resets `jobs` rows as needed,
3. Flips `campaigns.status` to `running`,
4. Registers `after(() => processCampaignJobs(campaignId, userId))`.

`src/lib/campaign/processor.ts`'s `processCampaignJobs` is the only code that ever sends a DM. It runs as a `while(true)` loop inside the Next.js `after()` callback of whichever request triggered it (the `/start` request, the `/resume` request, or the cron request) — there is still no separate worker process; this is an intentional, accepted design (see [improvement-ideas.md](improvement-ideas.md) for the scaling implication).

## Campaign scheduling

`campaigns.schedule_at` + `status='queued'` + a Vercel Cron job (`vercel.json`, every 5 minutes) hitting `GET /api/cron/promote-scheduled` (secured by comparing an `Authorization: Bearer $CRON_SECRET` header). `POST /start` decides whether to run immediately or defer to `queued` based on whether `schedule_at` is in the future and the campaign isn't already `queued` (hitting `/start` on an already-`queued` campaign is the "start now" override, used by the campaigns list UI's "Start now" button).

## Middleware

There is no `middleware.ts` anymore — it existed only to refresh a Supabase Auth cookie that no login flow ever produced. Route-level checks (`getXAuthContext()` returning `null` → 401, or page-level `redirect("/login")`) are the only gate on protected routes/pages.

## Multi-tenancy model

Unchanged from before: every domain table (`campaigns`, `leads`, `jobs`, `messages`, `x_accounts`, `user_settings`) has a `user_id` column (or is looked up transitively via one), and every query filters `.eq("user_id", auth.userId)`. This is **application-layer multi-tenancy** — there is no Postgres Row Level Security, and all access goes through the service-role client, which would bypass RLS regardless. This is treated as an accepted, understood tradeoff (see [database.md](database.md)) rather than an oversight to fix.

## Identity model

"Users" are not Supabase Auth users — the `users` table is keyed by the connecting X account's `x_user_id`, created/looked-up in `upsertUserAndXAccount()` during the OAuth callback (`src/lib/x/account-store.ts`). There is no other identity system.
