# Folder Structure

> Updated after the cleanup/hardening pass — see [CLAUDE.md](../../CLAUDE.md). Dead code called out in the earlier version of this document (Supabase Auth files, orphaned components, the BullMQ queue/worker) has been deleted; this reflects the current tree.

```
d:\campaign
├── scripts/setup-x-chat.mjs     # One-time X Chat key setup, run by the app owner
├── .env.example                 # Template for required env vars (see authentication.md)
├── vercel.json                  # Empty; scheduling runs from .github/workflows/promote-scheduled.yml
├── next.config.ts               # Next.js config (typedRoutes only)
├── eslint.config.mjs            # Flat ESLint config (next/core-web-vitals + next/typescript)
├── tailwind.config.ts           # Tailwind theme tokens (CSS-variable driven)
├── components.json              # shadcn/ui config (aliases only; no components generated yet)
├── tsconfig.json                # Strict TS config
├── package.json                 # Scripts: dev, build, start, lint
│
├── skill.md                     # X API skill reference (content managed outside this codebase's edits)
├── AGENTS.md                    # Original product PRD, kept for historical reference (see note at top of file)
├── README.md                    # Primary project documentation (setup, API list, feature list, limitations)
│
├── .github/skills/x-outreach-saas/SKILL.md   # Build-constraints skill doc for agent tooling
│
├── supabase/
│   ├── COMPLETE_SCHEMA.sql                    # Canonical, idempotent full schema (source of truth)
│   └── migrations/                            # Dated migrations documenting schema evolution
│       ├── 20260613_add_custom_message_campaign_support.sql
│       ├── 20260719_drop_conversations_reply_tracking.sql
│       ├── 20260720_add_rate_limiting.sql
│       └── 20260720_add_user_settings.sql
│
├── src/
│   ├── app/
│   │   ├── layout.tsx                         # Root HTML shell, fonts, metadata (HypeCraft Labs)
│   │   ├── page.tsx                           # "/" — redirects to /login
│   │   ├── globals.css
│   │   ├── login/page.tsx                     # Login screen (X OAuth button only)
│   │   ├── dashboard/
│   │   │   ├── page.tsx                       # Server component: metrics overview
│   │   │   ├── campaigns/
│   │   │   │   ├── page.tsx                   # Campaign list + create/start/pause/resume/cancel-schedule
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx               # Campaign detail (server): stats, template, per-lead table, history
│   │   │   │       └── campaign-detail-client.tsx  # Per-lead tracking table (client, polls every 8s)
│   │   │   ├── accounts/page.tsx              # X account list, connect, disconnect (client component)
│   │   │   ├── analytics/page.tsx             # Aggregate stats + 30-day chart + recent activity (client)
│   │   │   └── settings/page.tsx              # Default sender/pacing/schedule-delay form (client)
│   │   │
│   │   └── api/                               # Route handlers (see api-overview.md)
│   │       ├── auth/me/route.ts
│   │       ├── health/route.ts
│   │       ├── analytics/{route.ts,timeseries/route.ts}
│   │       ├── cron/promote-scheduled/route.ts    # Called by GitHub Actions; CRON_SECRET-gated
│   │       ├── settings/route.ts
│   │       ├── x/{accounts/{route.ts,[id]/route.ts},auth/start,callback,logout}/route.ts
│   │       ├── leads/{route.ts,[id]/route.ts,import/route.ts,import-custom/route.ts}
│   │       ├── campaigns/
│   │       │   ├── route.ts                   # list/create
│   │       │   └── [id]/
│   │       │       ├── route.ts               # get/update/delete
│   │       │       ├── start/route.ts          # runs now or defers to `queued` if schedule_at is future
│   │       │       ├── pause/route.ts
│   │       │       ├── resume/route.ts
│   │       │       ├── leads/route.ts         # per-lead tracking data
│   │       │       └── messages/route.ts      # message history
│   │       └── messages/{route.ts,[id]/route.ts}
│   │
│   ├── components/
│   │   ├── login-form.tsx
│   │   ├── layout/{app-shell,auth-frame,logo}.tsx
│   │   ├── ui/                                  # Badge, notice, dialog, toast, delivery bar, empty/loading states
│   │   ├── dashboard/section-header.tsx
│   │   └── campaigns/
│   │       ├── create-campaign-form.tsx        # Includes optional "schedule for later" field
│   │       ├── campaign-actions.tsx            # All lifecycle buttons, shared by list and detail
│   │       └── message-history.tsx
│   │
│   ├── lib/
│   │   ├── utils.ts
│   │   ├── auth/x-auth-context.ts              # Resolves signed session cookie → { userId, xUserId, username }
│   │   ├── db/admin.ts                         # Service-role Supabase client — the only DB client
│   │   ├── security/
│   │   │   ├── token-crypto.ts                 # AES-256-GCM encrypt/decrypt (requires TOKEN_ENCRYPTION_KEY)
│   │   │   └── rate-limit.ts                   # Postgres-backed fixed-window limiter
│   │   ├── http/api-error.ts                   # Standardized error response helper
│   │   ├── logging/logger.ts                   # Leveled logger
│   │   ├── validation/{campaigns,leads,settings}.ts   # Zod schemas
│   │   ├── settings/user-settings.ts           # Per-user settings (jsonb) get/save
│   │   ├── x/
│   │   │   ├── chat.ts                         # Encrypted X Chat sending
│   │   │   ├── oauth.ts                        # Authorize URL, code exchange, token refresh
│   │   │   ├── session.ts                      # Signed session cookie encode/decode
│   │   │   ├── account-store.ts                # User/account upsert, token refresh orchestration
│   │   │   ├── errors.ts                       # Classifies X send errors (recipient vs. sender)
│   │   │   └── client.ts                       # xApiFetch: rate-limit-aware X API fetch wrapper
│   │   ├── leads/resolve.ts                    # Username → X user ID lookup
│   │   ├── leads/import.ts                     # Which account to look leads up with; lead columns from X's answer
│   │   └── campaign/
│   │       ├── processor.ts                    # The DM-sending job loop (the only sender)
│   │       ├── lifecycle.ts                    # startCampaignNow(): shared by /start and the cron promoter
│   │       ├── queries.ts                      # getCampaignLeadsWithStatus(): shared per-lead join/display logic
│   │       └── template.ts                     # {{var}} template renderer
│   │
│   └── types/global.d.ts
│
└── node_modules/, .next/, .git/                 # Standard, excluded from analysis
```

## What's no longer here (and why)

- `middleware.ts`, `src/lib/supabase/{server,browser,config}.ts` — Supabase Auth scaffolding; deleted, never backed a working login flow.
- `src/app/signup/`, `src/app/auth/callback/` — empty directories from the same abandoned Supabase Auth attempt; deleted.
- `src/lib/queue/campaign-queue.ts`, `src/worker/campaign-worker.ts` — BullMQ producer/worker; deleted, never wired up (nothing ever called `.add()`).
- `src/components/feature-card.tsx`, `src/components/dashboard/stat-card.tsx`, `src/components/campaigns/campaigns-table.tsx`, `src/components/leads/{create-lead-form,import-leads-form,leads-table}.tsx`, `src/components/messages/messages-table.tsx`, `src/app/dashboard/dashboard-client.tsx` — orphaned components with zero importers; deleted.
- `src/app/api/campaigns/[id]/status/route.ts` — unused endpoint (no frontend caller); deleted.
- `conversations` table and everything reading/writing it — reply tracking, deliberately removed as a non-functional feature.
