# Improvement Ideas

> Updated after the cleanup/hardening pass and the subsequent production-readiness pass — see [CLAUDE.md](../../CLAUDE.md) and the change reports delivered alongside each. Nearly everything in the original version of this document has been resolved; this version documents what changed and what remains.

## Resolved in the production-readiness pass (campaign ops, app password gate)

- **Campaign management completed:** delete (single/bulk/all), duplicate, permanent stop (distinct from pause), all previously missing.
- **Campaign view completed:** manual per-lead send/retry, a clearer "view X profile" affordance, search/filter/sort over the lead list, CSV/JSON export.
- **Automatic retry removed:** `processor.ts` no longer requeues a failed job up to 3 times — a failure is terminal immediately; retrying is now an explicit manual action (`POST /api/campaigns/:id/leads/:leadId/retry`), reusing the same single-attempt-send code path (`attemptSendForJob`) as the automatic sender.
- **Activity log added:** campaign lifecycle + manual-action events, deliberately not a duplicate of the `messages` table.
- **App-wide password gate added:** `APP_PASSWORD` env var, `src/middleware.ts`, `/unlock` page — see [authentication.md](authentication.md).
- **Per-campaign send delay:** `campaigns.send_delay_ms` overrides the account-wide `sendPacingMs` setting for one campaign.
- **Status consistency fixed:** the campaigns list and campaign detail page previously colored `running` differently (green vs. blue) — now both, plus the per-lead table and message history, import from one shared `src/lib/campaign/status-labels.ts`.
- **Toasts + confirm dialogs added:** replaced `window.confirm`/`alert` (account disconnect) with a reusable `ConfirmDialog` + `useToast()`, applied to every new destructive/mutating action.
- **X Accounts reconnect affordance:** disconnected rows now show an explicit "Reconnect" link rather than relying on the generic top-of-page "Connect account" link.

## Resolved in the cleanup pass

**Unfinished/planned features — now built:**
- OAuth token refresh (`src/lib/x/account-store.ts`).
- Account disconnect (`DELETE /api/x/accounts/:id`) + a real X Accounts management page.
- Campaign scheduling (`schedule_at` → `queued` → Vercel Cron promotion → `running`).
- Analytics page wired to `/api/analytics` + a new `/api/analytics/timeseries` endpoint.
- Settings page (default sender account, send pacing, default schedule delay), backed by a new `user_settings` table.

**Removed entirely (dead/unfinished features):**
- Reply tracking (`conversations` table, `dm.read` scope, `has_reply` UI, reply-rate stats) — never worked, deliberately deleted rather than fixed.
- Supabase Auth scaffolding (`middleware.ts`, `src/lib/supabase/*`, empty `signup`/`auth` directories) — never backed a working login flow.
- BullMQ/Redis queue+worker (`src/lib/queue/campaign-queue.ts`, `src/worker/campaign-worker.ts`) — never wired up; the in-process sender is now the sole, intentional sending path.
- Seven orphaned frontend components with zero importers, plus one more found during the cleanup (`dashboard-client.tsx`).
- The unused `GET /api/campaigns/:id/status` endpoint.
- Admin dashboard, audit logs, Stripe billing, team workspaces — confirmed never present; explicitly out of scope, not attempted.

**Bugs fixed:**
- Campaigns list always showing 0 leads/sent/failed — `GET /api/campaigns` now returns real aggregate counts.
- `PATCH /api/campaigns/:id` now validates `status` against the enum before writing.
- `custom_sms` CSV column detection tightened to exact accepted header names (fuzzy `.includes()` fallback removed).
- `/start` now requires `lead.status === 'resolved'` (not just a truthy `x_user_id`) before creating a job for it.
- `messages.status = 'blocked'` is now actually written (X 403 responses), distinct from generic `'failed'`.
- N+1 per-lead existence checks in `/start` batched into two queries.

**Security:**
- Row Level Security's absence is now correctly documented everywhere (README previously claimed it was in place) as a deliberate, understood tradeoff rather than corrected by adding RLS (the service-role client would bypass it regardless — see [database.md](database.md)).
- `APP_SESSION_SECRET`/`TOKEN_ENCRYPTION_KEY` fallback chains removed; both required independently, documented in `.env.example`.
- Raw Postgres/X API error text is no longer returned to API clients anywhere — logged server-side via the new logger, generic message returned instead.
- Postgres-backed rate limiting added to every mutating route and the OAuth endpoints; outbound X API calls are paced/retried around X's own rate-limit headers.

**Code quality:**
- Zod validation (`src/lib/validation/*`) replacing hand-rolled `as {...}` casts on the routes that had them.
- A shared `getCampaignLeadsWithStatus()` (`src/lib/campaign/queries.ts`) instead of the per-lead join being inlined in the route.
- A leveled logger (`src/lib/logging/logger.ts`) replacing scattered `console.*` calls in server-side code.
- Consistent `{ error, code?, details? }` API error shape via `src/lib/http/api-error.ts`.
- A working ESLint setup was added (there wasn't one at all before — `next lint` had no config and would prompt interactively); the codebase is lint-clean.

## Remaining known gaps (not attempted, or deliberately deferred)

0. **`activity_log` grows unbounded**, same shape as the `rate_limit_hits` gap below — no automatic pruning. Lower urgency than `rate_limit_hits` since it's one row per lifecycle/manual event rather than one per rate-limit check, but worth the same eventual cleanup pass.
0a. **Cancelled jobs from a stopped campaign are not cleaned up** — they sit in `jobs` with `status='cancelled'` indefinitely (harmless, just not pruned). Consistent with this repo's general "no down-migrations, no automatic pruning" style so far.
0b. **No full campaign-edit UI.** The generic `PATCH /api/campaigns/:id` route supports updating name/message template/sender account/schedule/delay, but the frontend only exposes the delay as editable indirectly (create-time) plus the existing schedule-cancel action — there's no "edit an existing campaign's name/template" form. Out of scope for this pass; flagged as a natural next UI addition since the API already supports it.
1. **`rate_limit_hits` grows unbounded.** No automatic cleanup of expired windows is wired up. Documented in the migration file as a follow-up (`DELETE FROM rate_limit_hits WHERE window_start < now() - interval '1 day'` on some schedule — e.g. piggybacking on the existing cron infrastructure).
2. **The in-process sender is still bounded by a single request's `after()` execution window.** This was an explicit, discussed tradeoff (see [CLAUDE.md](../../CLAUDE.md) point 3) rather than an oversight — finishing a real queue/worker architecture would require a host for an always-on process, which is out of scope for a Vercel-only deployment. `/resume`'s stuck-job recovery remains the mitigation for interrupted runs.
3. **CSV import is still sequential** (one X API call per row, in order) — now bounded by a 200-row cap and paced by `xApiFetch`, but a large import still takes proportionally longer than a parallelized approach would. Not parallelized because X's per-endpoint rate limits make aggressive concurrency risky without more sophisticated multi-key/backoff coordination than is justified here.
4. **No generated Supabase `Database` type.** The admin client is intentionally typed `<any>` (with an inline comment explaining why) rather than `never`-typed against an absent schema. Generating real types (`supabase gen types typescript`) would be a genuine type-safety improvement but requires live database access this environment doesn't have.
5. **`rate_limit_hits`/`user_settings` migrations are additive-only.** No down-migrations were written (consistent with the rest of this repo's migration style — see [database.md](database.md)).
6. **No automated test suite exists** for any of the changes in this pass (there wasn't one before either). Verification was done via `npm run build` + `npm run lint` after every phase; no live browser/API smoke test was run in this environment (see the change report's test plan checklist for what to verify manually).

## Refactoring opportunities not taken (judged out of proportion for this pass)

- A full generated-types pass across every Supabase query (would require DB access to generate against).
- Splitting `src/app/api/campaigns/[id]/start/route.ts` further — it's now smaller (delegates to `startCampaignNow`) but still handles a lot of validation inline; left as-is since further extraction would be abstraction for its own sake at this point.
