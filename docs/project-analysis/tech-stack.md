# Tech Stack

> Updated after the cleanup/hardening pass described in [CLAUDE.md](../../CLAUDE.md). This file previously documented a scaffold with dead code (Supabase Auth, BullMQ) and unimplemented features (scheduling, token refresh, rate limiting); those gaps are now closed.

## Runtime & framework

| Layer | Technology | Notes |
|---|---|---|
| Framework | Next.js 15 (App Router) | `typedRoutes: true` in [next.config.ts](../../next.config.ts). |
| Language | TypeScript | `strict: true` in [tsconfig.json](../../tsconfig.json). |
| UI library | React 19 | |
| Styling | Tailwind CSS 3 | CSS variable-driven theme tokens. |
| Charts | recharts 3 | Used on the Analytics page (`src/app/dashboard/analytics/page.tsx`). |
| Icons | lucide-react | |
| Fonts | `next/font/google` | Space Grotesk + IBM Plex Mono. |
| Linting | ESLint 9 (flat config, `eslint.config.mjs`) + `eslint-config-next` | Previously the repo had a `lint` script but no ESLint config at all (`next lint` would prompt interactively). Now configured and clean. |

## Backend & data

| Concern | Technology | Notes |
|---|---|---|
| API layer | Next.js Route Handlers | `src/app/api/**/route.ts`. |
| Database | PostgreSQL via Supabase | Schema in [supabase/COMPLETE_SCHEMA.sql](../../supabase/COMPLETE_SCHEMA.sql). |
| DB access | `@supabase/supabase-js` | Used exclusively through a service-role admin client ([src/lib/db/admin.ts](../../src/lib/db/admin.ts)). No RLS (see [database.md](database.md)) — this is a known, accepted tradeoff, not an oversight. |
| Auth | Custom X OAuth 2.0 (PKCE) + signed session cookie | `@supabase/ssr` and all Supabase Auth code (`middleware.ts`, `src/lib/supabase/*`) were removed — they never backed a working login flow. |
| Validation | Zod | `src/lib/validation/*` — campaigns, leads, settings. |
| Rate limiting | Postgres-backed (`rate_limit_hits` table + `rate_limit_hit()` function) | `src/lib/security/rate-limit.ts`. No Redis dependency. |
| Logging | `src/lib/logging/logger.ts` | Leveled logger; server-side `console.*` calls were consolidated into it. |
| CSV parsing | papaparse | |
| Crypto | Node's built-in `node:crypto` | AES-256-GCM token encryption, HMAC-SHA256 session signing. |

## X (Twitter) integration

- Direct `fetch`/`xApiFetch` calls to `https://api.x.com/2/...`. The one SDK is `@xdevplatform/chat-xdk-server` (WASM, listed in `serverExternalPackages`), used for X Chat encryption only. `juicebox-sdk` is a dev dependency for `npm run setup:x-chat`.
- OAuth 2.0 Authorization Code + PKCE (S256), with token refresh (`refreshAccessToken` in `src/lib/x/oauth.ts`, orchestrated by `src/lib/x/account-store.ts`).
- Scopes: `users.read tweet.read dm.read dm.write offline.access` (`dm.read` is there for X Chat only).
- `src/lib/x/client.ts` (`xApiFetch`) paces requests around X's rate-limit headers and retries 429/5xx with backoff; used everywhere except the one-time-use OAuth code exchange (documented in-line as an intentional exception).

## Removed since the previous version of this document

- `@supabase/ssr`, `bullmq`, `ioredis`, `tsx` — all removed as dependencies (dead code paths deleted alongside them: Supabase Auth scaffolding, the BullMQ queue/worker).
- `src/middleware.ts`, `src/lib/supabase/{server,browser,config}.ts` — deleted.
- `src/lib/queue/campaign-queue.ts`, `src/worker/campaign-worker.ts` — deleted; the in-process sender (`src/lib/campaign/processor.ts`, via `after()`) is the one and only sending path.

## Added since the previous version of this document

- `zod` — request validation.
- `recharts` — analytics charts.
- `eslint` + `eslint-config-next` + `@eslint/eslintrc` — a working lint setup (there wasn't one before).

## Deployment target

- Vercel. [vercel.json](../../vercel.json) now exists, defining a Cron job (`*/5 * * * *`) that hits `/api/cron/promote-scheduled` to promote scheduled campaigns.
