> Note: this is the original product spec/PRD, kept for historical reference. The codebase has since evolved (see [CLAUDE.md](CLAUDE.md) and [docs/project-analysis/](docs/project-analysis/) for the current-state source of truth) — several items here (email/password + Google login, Stripe billing, admin dashboard, reply tracking, `node-twitter-api-v2`) were never built or were deliberately removed.

X Outreach SaaS - Product Requirements Document

Overview

Build a SaaS platform that allows users to connect their X (Twitter) accounts, import leads, create outreach campaigns, send Direct Messages through the official X API, and track campaign performance.

The platform is multi-tenant.

Each customer manages their own X accounts.

The platform never controls accounts without user authorization.

Users connect accounts through OAuth and all actions are performed on behalf of authenticated users.

---

Goals

Users should be able to:

1. Create an account
2. Connect X accounts
3. Import leads
4. Create outreach campaigns
5. Send DMs
6. Track delivery
7. Track replies
8. Manage multiple X accounts
9. Scale campaigns safely
10. Add AI automation later

---

Tech Stack

Frontend:

- Next.js 15
- TypeScript
- TailwindCSS
- Shadcn UI

Backend:

- Next.js API Routes

Database:

- PostgreSQL
- Supabase

Queue:

- BullMQ
- Redis

Authentication:

- Supabase Auth

X SDK:

- node-twitter-api-v2

Deployment:

- Vercel

Storage:

- Supabase Storage

---

Architecture

User
↓
Frontend
↓
Backend API
↓
PostgreSQL
↓
Queue System
↓
X API

Workers run separately from frontend.

Workers process campaigns.

Workers send DMs.

Workers update delivery status.

---

Core Features

Feature 1 - User Authentication

Requirements:

- Email/password login
- Google login
- Password reset
- Email verification

Database:

users

id
email
name
created_at
updated_at

---

Feature 2 - Connect X Account

Users can connect one or more X accounts.

OAuth 2.0 Authorization Code Flow with PKCE.

Required scopes:

- dm.write
- dm.read
- users.read
- tweet.read

Store:

x_accounts

id
user_id
x_user_id
username
display_name
profile_image
access_token
refresh_token
token_expires_at
created_at

Requirements:

- Connect account
- Disconnect account
- Refresh tokens automatically
- Display connected accounts

---

Feature 3 - Lead Management

Import leads from:

- CSV
- Google Sheets
- Manual entry

Database:

leads

id
user_id
username
x_user_id
display_name
status
created_at

Statuses:

- pending
- resolved
- failed

Lead Resolution Process:

username
→ X User Lookup API
→ x_user_id
→ save

Do not send DMs until x_user_id exists.

---

Feature 4 - Campaign Management

Users create campaigns.

campaigns

id
user_id
name
message_template
status
created_at

Statuses:

- draft
- queued
- running
- paused
- completed
- failed

Campaign Screen:

- Name
- Message Template
- Sender Accounts
- Lead Source
- Schedule

---

Feature 5 - Message Templates

Support variables.

Example:

Hello {{name}}

We help founders create AI content.

Template Variables:

- username
- display_name

Future:

- custom variables

---

Feature 6 - Campaign Queue

Never send messages immediately.

Every campaign creates jobs.

jobs

id
campaign_id
lead_id
sender_account_id
status
attempts
error
created_at

Statuses:

- pending
- processing
- sent
- failed

BullMQ Requirements:

- Retry failed jobs
- Delay support
- Rate limiting
- Pause campaign
- Resume campaign

---

Feature 7 - DM Sending

Official X API only.

Workflow:

lead
→ x_user_id
→ sender account token
→ send DM

Store result:

messages

id
campaign_id
lead_id
sender_account_id
dm_event_id
status
sent_at
error

Statuses:

- sent
- failed
- blocked

Possible Failures:

- recipient disabled DMs
- recipient not reachable
- token expired
- rate limit

---

Feature 8 - Reply Tracking

Store conversations.

conversations

id
campaign_id
lead_id
sender_account_id
dm_conversation_id
last_message_at

Future:

- AI reply assistant
- inbox

---

Feature 9 - Analytics

Dashboard Metrics:

Connected Accounts

Campaigns

Messages Sent

Messages Failed

Reply Rate

Response Rate

Active Campaigns

Charts:

- daily sends
- replies
- campaign performance

---

Admin Dashboard

Admin can:

- View users
- Suspend users
- View campaign activity
- View system logs
- View API usage

Tables:

admins
audit_logs

---

Billing

Stripe Integration

Plans:

Starter

- 1 X account
- 500 leads

Pro

- 5 X accounts
- 5,000 leads

Agency

- Unlimited accounts
- Unlimited campaigns

Track:

subscription_id
plan
status

---

Security

Encrypt:

- access_token
- refresh_token

Never expose tokens to frontend.

All X API requests happen on backend.

Use Row Level Security.

Validate ownership before every query.

---

API Endpoints

Auth

POST /api/auth/login

POST /api/auth/register

POST /api/auth/logout

X Accounts

GET /api/x/accounts

POST /api/x/connect

DELETE /api/x/account/:id

Leads

POST /api/leads/import

GET /api/leads

DELETE /api/leads/:id

Campaigns

POST /api/campaigns

GET /api/campaigns

PATCH /api/campaigns/:id

DELETE /api/campaigns/:id

Campaign Actions

POST /api/campaigns/:id/start

POST /api/campaigns/:id/pause

POST /api/campaigns/:id/resume

Messages

GET /api/messages

GET /api/messages/:id

Analytics

GET /api/analytics

---

Future Features don't do this rn.

Phase 2

- AI personalization
- AI first-line generation
- AI lead scoring
- Auto follow-ups

Phase 3

- CRM integrations
- Team workspaces
- Shared inbox
- Webhooks

Phase 4

- LinkedIn integration
- Instagram integration
- Multi-channel campaigns

---

Development Phases

Phase 1

- Authentication
- Database
- X OAuth

Phase 2

- Lead import
- User lookup

Phase 3

- Campaign creation

Phase 4

- Queue system

Phase 5

- DM sending

Phase 6

- Analytics

Phase 7

- Billing

Phase 8

- AI features

---

Success Criteria

A user should be able to:

1. Register
2. Connect X account
3. Import 100 leads
4. Create campaign
5. Start campaign
6. Queue messages
7. Send DMs through official X API
8. View analytics
9. Track replies

The entire system must be production-ready, multi-tenant, scalable, secure, and designed for SaaS usage.A few corrections before you hand this to Claude:

Official X DM endpoints require OAuth user authentication and scopes such as dm.write, dm.read, users.read, and tweet.read. App-only authentication cannot send DMs.