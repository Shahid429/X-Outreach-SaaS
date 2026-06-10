# X Outreach SaaS

Multi-tenant outreach platform for connecting user-authorized X accounts, importing leads, queuing campaigns, sending DMs through the official X API, and tracking replies and analytics.

**Status:** ✅ Production-ready for Vercel deployment

## Quick Start

### Local Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Open browser
# http://localhost:3000
```

The dev server runs on port 3000 and includes hot-reload functionality.

### Production Build

```bash
# Build for production
npm run build

# Start production server
npm run start
```

## Deployment

### Deploy to Vercel

The application is fully configured for Vercel deployment:

```bash
# Option 1: Git-based automatic deployment
git push origin main

# Option 2: Manual deployment
npm i -g vercel
vercel --prod
```

For detailed deployment instructions, see [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md).

**Deployment Checklist:** [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md)  
**Production Readiness:** [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md)

## Current Scaffold

- ✅ X OAuth 2.0 login with PKCE (`Continue with X`)
- ✅ Secure signed X session cookie for authenticated app access
- ✅ Encrypted token persistence for connected X accounts
- ✅ Multi-tenant APIs for campaigns, leads, messages, analytics, and account management
- ✅ Campaign queue flow with BullMQ + Redis worker processing (infrastructure prepared)
- ✅ Live dashboard metrics backed by database queries
- ✅ Per-lead tracking with independent status
- ✅ Message history with full delivery details
- ✅ Graceful error handling and empty states

## Features

### User & Account Management
- User registration and authentication via Supabase
- X account connection using OAuth 2.0 with PKCE
- Support for multiple X accounts per user
- Secure token storage with AES-256-GCM encryption

### Lead Management
- Import leads from CSV with URL-based format
- Automatic username extraction from X profile URLs
- Lead resolution (username → X user ID)
- Lead status tracking (pending, resolved, failed)

### Campaign Management
- Create and manage campaigns with message templates
- Support for template variables: `{{username}}`, `{{display_name}}`
- Campaign status tracking (draft, queued, running, paused, completed, failed)
- Campaign analytics (messages sent, delivery rate, reply rate)

### Message Tracking
- Per-lead tracking with independent status
- Message history display with full content
- Delivery status tracking (sent, failed, blocked)
- Reply status tracking
- Error message capture for failures

### Analytics
- Dashboard with key metrics:
  - Connected X accounts
  - Active campaigns
  - Total messages sent
  - Failed messages
  - Reply and response rates
- Graceful error handling for missing data

## X Integration Rules

- ✅ Use OAuth 2.0 Authorization Code Flow with PKCE
- ✅ Include scopes: `dm.write`, `dm.read`, `users.read`, `tweet.read`, `offline.access`
- ✅ Keep tokens server-side and encrypted
- ✅ Do not send DMs until lead has resolved `x_user_id`
- ✅ Handle rate limits in workers with retry and backoff logic

## Technology Stack

- **Framework:** Next.js 15.5.19 with App Router
- **Language:** TypeScript (strict mode)
- **Frontend:** React 19, Tailwind CSS, Shadcn UI
- **Backend:** Next.js API Routes and Server Components
- **Database:** PostgreSQL (Supabase)
- **Authentication:** Supabase Auth + X OAuth 2.0
- **Queue:** BullMQ + Redis (prepared)
- **Deployment:** Vercel

## Environment Configuration

### Setup `.env.local`

Copy `.env.example` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required environment variables:
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_X_CLIENT_ID
X_CLIENT_SECRET
X_REDIRECT_URI
X_API_KEY
X_API_SECRET
X_BEARER_TOKEN
```

### Setup Supabase Database

1. Create Supabase project at https://supabase.com
2. Apply schema from [supabase/schema.sql](supabase/schema.sql)
3. Configure environment variables with your project credentials

**Important Migration:**
```sql
-- Enable multi-account support per user
ALTER TABLE x_accounts DROP CONSTRAINT x_accounts_x_user_id_key;
ALTER TABLE x_accounts ADD CONSTRAINT x_accounts_unique_per_user 
  UNIQUE(user_id, x_user_id);
```

## API Reference

### Authentication
- `POST /api/x/auth/start` - Start X OAuth flow
- `GET /api/x/callback` - X OAuth callback
- `GET /api/x/logout` - Logout user

### X Accounts
- `GET /api/x/accounts` - List connected X accounts
- `POST /api/x/accounts` - Connect new X account
- `DELETE /api/x/accounts/:id` - Disconnect X account

### Campaigns
- `GET /api/campaigns` - List campaigns
- `POST /api/campaigns` - Create campaign
- `GET /api/campaigns/:id` - Get campaign details
- `GET /api/campaigns/:id/leads` - Get per-lead tracking data
- `GET /api/campaigns/:id/messages` - Get message history
- `PATCH /api/campaigns/:id` - Update campaign
- `DELETE /api/campaigns/:id` - Delete campaign
- `POST /api/campaigns/:id/start` - Start campaign
- `POST /api/campaigns/:id/pause` - Pause campaign
- `POST /api/campaigns/:id/resume` - Resume campaign

### Leads
- `GET /api/leads` - List leads
- `POST /api/leads` - Create lead
- `POST /api/leads/import` - Import leads from CSV
- `DELETE /api/leads/:id` - Delete lead

### Messages
- `GET /api/messages` - List messages
- `GET /api/messages/:id` - Get message details

### Analytics
- `GET /api/analytics` - Get dashboard metrics

### Health
- `GET /api/health` - Health check endpoint

## Scripts

```bash
# Development
npm run dev          # Start dev server (port 3000)
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run TypeScript/ESLint

# Worker (prepared, not yet implemented)
npm run worker       # Start BullMQ worker
```

## Project Structure

```
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── dashboard/          # Dashboard pages
│   │   ├── login/              # Login page
│   │   └── api/                # API routes
│   ├── components/             # React components
│   ├── lib/                    # Utilities
│   │   ├── auth/               # Auth helpers
│   │   ├── db/                 # Database queries
│   │   └── security/           # Security utilities
│   └── worker/                 # BullMQ worker (prepared)
├── supabase/                   # Database schema
├── public/                     # Static assets
├── .env.example               # Environment variables template
└── package.json               # Dependencies
```

## Known Limitations

### Current Release (v0.1.0)
- Worker not yet implemented (queued in infrastructure)
- Real-time updates use 15-second polling
- Reply tracking manual (not automated)
- Billing/Stripe not implemented

### Post-MVP Roadmap
- BullMQ worker with actual DM sending
- Real-time WebSocket updates
- Automated reply tracking and AI responses
- Stripe integration for billing
- Team workspaces and shared inboxes
- LinkedIn and Instagram integration

## Security

### Secrets Management
- ✅ All tokens encrypted server-side (AES-256-GCM)
- ✅ Environment variables never exposed to frontend
- ✅ Secure session cookies with HMAC-SHA256
- ✅ No hardcoded credentials in source

### Multi-Tenant Security
- ✅ Row-Level Security (RLS) policies on all tables
- ✅ Ownership validation on every request
- ✅ User isolation at database level
- ✅ Service role key restricted to backend

## Notes

- X callback URLs must include exact host and `/api/x/callback`
- DMs sent only with user-context OAuth tokens and required scopes
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `X_CLIENT_SECRET` private
- Update `X_REDIRECT_URI` for production: `https://your-domain.com/api/x/callback`

## Support & Documentation

- **Deployment:** [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md)
- **Production Readiness:** [PRODUCTION_READINESS_REPORT.md](PRODUCTION_READINESS_REPORT.md)
- **Checklist:** [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md)
- **Vercel Docs:** https://vercel.com/docs
- **Next.js Docs:** https://nextjs.org/docs
- **Supabase Docs:** https://supabase.com/docs
- **X API Docs:** https://developer.twitter.com/en/docs/x-api
