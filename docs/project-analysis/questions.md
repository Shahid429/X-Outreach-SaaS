# Open Questions

> Updated after the cleanup/hardening pass and the subsequent production-readiness pass — see [CLAUDE.md](../../CLAUDE.md). Most questions from earlier versions of this document were resolved as explicit decisions during those passes (recorded below); a few genuinely new ones came up during implementation.

## Resolved during the production-readiness pass

1. **Stop vs. Pause semantics** — resolved (confirmed with the user): Stop is permanent/terminal (cancels remaining jobs, no resume — only duplicate); Pause remains resumable. Required a small schema change (`stopped`/`cancelled` added to the relevant CHECK constraints).
2. **Activity log scope** — resolved (confirmed with the user): lifecycle + manual-action events only, not a duplicate of every automatic DM send/failure already in `messages`.
3. **App password gate cookie lifetime** — 30 days, not configurable via env var. A judgment call; revisit if a shorter/longer session is wanted per deployment.
4. **`src/` vs. root `middleware.ts`** — not a product question, but worth recording as a real gotcha hit during this pass: with a `src/` directory layout, Next.js silently ignores a root-level `middleware.ts` (empty `middleware-manifest.json`, no build error). It must live at `src/middleware.ts`. Confirmed by testing both locations against a clean build.
5. **Manual retry eligibility** — currently allowed for both `failed` and `blocked` message statuses (not just `failed`), since a manual, user-initiated retry is a different risk profile than an automatic loop — X's "DMs closed" response could change if the recipient's settings changed since the last attempt. Worth revisiting if this turns out to be a common source of wasted API calls.

## Resolved during the cleanup pass

1. **Sending engine** — resolved: keep the in-process `after()` sender, delete BullMQ/Redis entirely.
2. **Rate limiting backend** — resolved: Postgres-backed (`rate_limit_hits` table), no new infra dependency.
3. **Scheduling trigger** — resolved: Vercel Cron hitting a new internal endpoint, secured by `CRON_SECRET`.
4. **Auth removal scope** — resolved: keep X-OAuth "connect account" (it's how the app obtains a DM-sending token), remove only the dead Supabase Auth scaffolding.
5. **Database** — resolved: Supabase Postgres stays; only the Auth pieces of the Supabase integration were removed.
6. Whether RLS should be added — resolved: not added (the service-role client bypasses it regardless); the README's inaccurate claim was corrected instead of chasing a fix that wouldn't change actual behavior.
7. Whether `campaigns.status = 'queued'` should mean something — resolved: it now represents "waiting for `schedule_at`."
8. Whether `messages.status = 'blocked'` should be set — resolved: yes, on a 403 from the DM-send API.
9. Whether the "coming soon" pages should be built — resolved: yes, all three (Accounts, Analytics, Settings) are now real.
10. Whether `DELETE /api/x/accounts/:id` should be built — resolved: yes, as a soft-disconnect (see the reasoning in [authentication.md](authentication.md) — a hard delete would cascade-destroy message/job history).
11. Whether to consolidate/archive the 12 root-level markdown files — resolved: the 10 stale point-in-time setup/fix docs were deleted; `README.md` and `CLAUDE.md` were rewritten as the current source of truth; `skill.md`/`AGENTS.md` were kept as historical PRD reference with a pointer note added.

## New questions surfaced during implementation

1. **`rate_limit_hits` cleanup.** The table has no automatic pruning of expired windows. Is there an existing scheduled-job mechanism this should piggyback on (the new cron infrastructure could plausibly run a cleanup pass too), or should this wait until it's actually observed to matter operationally?
2. **Default rate limit numbers.** The chosen limits (`DEFAULT_MUTATION: 30/60s`, `CAMPAIGN_SEND: 10/60s`, `CSV_IMPORT: 5/60s`, `OAUTH: 20/600s`) are reasonable defaults but untested against real usage patterns — worth revisiting once there's production traffic to look at.
3. **CSV import row cap (200).** Chosen to keep a single request's execution time bounded given sequential per-row X API calls. If real users regularly need larger imports, the next step would be a background/chunked import job rather than raising the cap (which would just push the execution-time problem further out).
4. **`skill.md` at the repo root appears to be managed independently of this codebase's own edits** — during this session its content changed (from the original PRD text to an X API reference skill doc) without any edit made here. If that file is synced/owned by external tooling, it's worth confirming this repo shouldn't be the source of truth for it, so a future pass doesn't accidentally conflict with whatever manages it.
5. **Generated Supabase types.** Worth scheduling as a follow-up once there's a way to run `supabase gen types typescript` against the real project — would let the admin client drop its `<any>` typing.

## Assumptions carried forward / made during this pass

- Assumed Vercel Cron's automatic `Authorization: Bearer $CRON_SECRET` header injection (triggered by the env var being named exactly `CRON_SECRET`) is still current Vercel behavior; not verified against a live deployment in this environment.
- Assumed a 500-character cap for `custom_sms` is still the correct product decision (confirmed via git history — a prior commit deliberately reverted an increase to 5000 back down to 500, suggesting it maps to a real X API/UX constraint, not an arbitrary choice).
- Assumed disconnecting an X account should preserve historical delivery data rather than delete it — a product judgment call made without explicit sign-off; flagged clearly in the change report for review.
