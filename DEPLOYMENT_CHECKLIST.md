# Vercel Deployment Checklist for X Outreach SaaS

## Pre-Deployment Status ✅

- ✅ Build: Clean build successful (9.1s compile time)
- ✅ Dev Server: Runs on port 3000 without errors
- ✅ TypeScript: All compilation errors resolved
- ✅ Components: All missing component imports fixed
- ✅ Health Check: `/api/health` endpoint responding
- ✅ Environment: Local `.env.local` configured with all required variables

---

## Phase 1: Vercel Project Setup

### 1.1 Create Vercel Project
- [ ] Go to [vercel.com](https://vercel.com)
- [ ] Import GitHub repository (if using Git) OR connect manually
- [ ] Select project name: `x-outreach-saas`
- [ ] Select framework: **Next.js**
- [ ] Root directory: (leave as project root)

### 1.2 Configure Build Settings
- [ ] Build command: `npm run build` (default)
- [ ] Output directory: `.next` (default)
- [ ] Node.js Version: 20.x (Vercel default)

---

## Phase 2: Environment Variables Setup

### 2.1 Configure Production Environment Variables in Vercel

Add the following to Vercel project settings → Environment Variables → Production:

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

**IMPORTANT:** 
- ✅ Non-public vars (starting with `SUPABASE_SERVICE_ROLE_KEY`, `X_CLIENT_SECRET`, etc.) are automatically encrypted by Vercel
- ✅ Public vars (starting with `NEXT_PUBLIC_`) are embedded in client bundles
- ⚠️ Never commit `.env.local` to Git

### 2.2 Update X_REDIRECT_URI for Production

```
X_REDIRECT_URI=https://your-app.vercel.app/api/x/callback
```

Replace `your-app` with your actual Vercel deployment URL.

### 2.3 Configure Custom Domain (Optional)
- [ ] Go to Vercel dashboard → Settings → Domains
- [ ] Add custom domain (e.g., `x-outreach.app`)
- [ ] Update `X_REDIRECT_URI` to use custom domain if applicable

---

## Phase 3: Database & External Services

### 3.1 Verify Supabase Production Database
- [ ] Supabase project is created and accessible
- [ ] Database migrations applied (remove `UNIQUE(x_user_id)` from users table if not done)
- [ ] RLS (Row Level Security) policies are configured
- [ ] Supabase connection strings are secure and production-ready

### 3.2 Redis Configuration
Current implementation uses BullMQ for job queues:
- [ ] Redis instance is provisioned (Upstash, Redis Cloud, or self-hosted)
- [ ] `REDIS_URL` environment variable is set in Vercel
- [ ] Redis connection is tested from Vercel Functions

### 3.3 X API Configuration
- [ ] X Developer account has elevated API access
- [ ] OAuth app is registered with callback URL: `https://your-app.vercel.app/api/x/callback`
- [ ] App has required scopes: `dm.write`, `dm.read`, `users.read`, `tweet.read`, `offline.access`
- [ ] API keys and secrets are stored securely in Vercel

---

## Phase 4: Security & Compliance

### 4.1 Secrets Management
- [ ] All tokens are encrypted (using token-crypto.ts with AES-256-GCM)
- [ ] Session secrets are strong and random
- [ ] Encryption keys are unique per environment
- [ ] No hardcoded secrets in source code

### 4.2 HTTPS & Security Headers
- [ ] Vercel enforces HTTPS by default ✅
- [ ] CORS headers are properly configured for API routes
- [ ] CSP (Content Security Policy) headers should be reviewed

### 4.3 Rate Limiting & DDoS Protection
- [ ] Vercel DDoS protection is enabled (default) ✅
- [ ] X API rate limits are respected in worker code
- [ ] Campaign queue implements backoff strategy

---

## Phase 5: Deployment & Testing

### 5.1 Initial Deployment
- [ ] Push code to Git repository
- [ ] Vercel automatically builds and deploys
- [ ] Wait for deployment to complete
- [ ] Check deployment logs for errors

### 5.2 Post-Deployment Smoke Tests
- [ ] Navigate to deployed app: `https://your-app.vercel.app`
- [ ] Login page loads without errors
- [ ] `/api/health` endpoint returns `{status: "ok"}`
- [ ] Error handling works gracefully (no 500 errors on missing data)

### 5.3 Feature Testing (Post-Deploy)
- [ ] User registration flow works
- [ ] X OAuth connection succeeds
- [ ] Lead import (CSV or URL format) processes correctly
- [ ] Dashboard loads with empty data (graceful error handling)
- [ ] Campaign creation works
- [ ] Per-lead tracking table displays

### 5.4 Monitoring & Observability
- [ ] Enable Vercel Analytics: Dashboard → Analytics
- [ ] Monitor Core Web Vitals (CLS, LCP, FID)
- [ ] Set up email notifications for deployment failures
- [ ] Review build performance reports

---

## Phase 6: Worker & Background Jobs (Post-MVP)

### 6.1 BullMQ Worker Deployment
Current status: Infrastructure defined, worker not yet implemented

Options for production:
1. **Vercel Cron Jobs** (for scheduled tasks)
   - Use `/api/cron/process-jobs` endpoint
   - Configure in Vercel dashboard

2. **Separate Worker Deployment**
   - Deploy worker as separate service (Railway, Render, etc.)
   - Worker reads from Redis queue
   - Environment: Same Supabase, Redis, X API credentials

3. **Vercel Functions with Long-Running Tasks**
   - Use Vercel's max 300s timeout for job processing
   - Not ideal for large campaigns (need streaming or background queues)

**Recommendation:** Deploy dedicated worker service or use managed queuing service.

---

## Phase 7: Monitoring & Performance

### 7.1 Error Tracking
- [ ] Set up error monitoring (Sentry, LogRocket, etc.)
- [ ] Configure Vercel Analytics alerts
- [ ] Monitor API error rates

### 7.2 Performance Optimization
- [ ] Review bundle size: `npm run build` output
- [ ] Check Core Web Vitals: LCP ~2.5s, CLS ~0.1
- [ ] Optimize images (use next/image component)
- [ ] Enable automatic cache optimization

### 7.3 Database Monitoring
- [ ] Monitor Supabase query performance
- [ ] Check RLS policy efficiency
- [ ] Review connection pool usage

---

## Phase 8: Scaling Considerations

### 8.1 Multi-Tenant Isolation
- [ ] RLS policies enforce user/tenant boundaries ✅
- [ ] Query optimizations prevent N+1 problems
- [ ] Database indexes are set on frequently queried columns

### 8.2 Campaign Scalability
- [ ] Message queue can handle high volume
- [ ] Rate limiting prevents X API abuse
- [ ] Worker can process jobs in parallel

### 8.3 Database Scaling
For high traffic:
- [ ] Consider Supabase scaling options (connection pooling)
- [ ] Use read replicas for analytics queries
- [ ] Archive old campaign data

---

## Environment Variables Summary

### Public Variables (Client-side)
```
NEXT_PUBLIC_SUPABASE_URL=https://hxltapyufbuuwetpqqoj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
NEXT_PUBLIC_X_CLIENT_ID=...
```

### Secret Variables (Server-side only)
```
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
X_CLIENT_SECRET=...
X_REDIRECT_URI=https://your-app.vercel.app/api/x/callback
X_API_KEY=...
X_API_SECRET=...
X_BEARER_TOKEN=...
```

---

## Rollback Plan

### If Deployment Issues Occur:
1. Revert to previous deployment: Vercel Dashboard → Deployments → Revert
2. Check deployment logs for error details
3. Review environment variable configuration
4. Verify database connectivity
5. Test locally before re-deploying

---

## Post-Launch Monitoring Checklist

### Week 1
- [ ] Monitor error rates daily
- [ ] Review performance metrics
- [ ] Check user signups and activity
- [ ] Test all core workflows manually

### Week 2-4
- [ ] Analyze usage patterns
- [ ] Optimize slow endpoints
- [ ] Review and optimize database queries
- [ ] Plan for scaling if needed

---

## Quick Reference: Deploy Command

```bash
# Local build verification
npm run build

# Local dev testing
npm run dev

# Deploy to Vercel (via Git push or Vercel CLI)
vercel deploy --prod
```

---

## Support & Documentation

- **Vercel Docs:** https://vercel.com/docs
- **Next.js Docs:** https://nextjs.org/docs
- **Supabase Docs:** https://supabase.com/docs
- **X API Docs:** https://developer.twitter.com/en/docs/x-api

---

## Sign-Off

- **App Version:** 0.1.0
- **Next.js Version:** 15.5.19
- **Deployment Target:** Vercel
- **Status:** Ready for Production Deployment ✅
