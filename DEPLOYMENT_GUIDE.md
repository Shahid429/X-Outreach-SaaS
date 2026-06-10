# Vercel Deployment Guide for X Outreach SaaS

## Overview

This guide provides step-by-step instructions for deploying the X Outreach SaaS application to Vercel, a production-ready platform for Next.js applications.

**Status:** ✅ Application is production-ready for deployment

---

## Prerequisites

Before deploying to Vercel, ensure you have:

1. ✅ **Vercel Account** - Sign up at https://vercel.com
2. ✅ **GitHub/GitLab/Bitbucket Repository** - Code repository for automatic deployments
3. ✅ **Supabase Project** - PostgreSQL database with configured tables
4. ✅ **X Developer Account** - With elevated API access for OAuth and DM API
5. ✅ **Environment Variables** - All secrets ready to configure

---

## Step 1: Prepare Your Code

### 1.1 Ensure Clean Git History

```bash
# Stage all changes
git add .

# Commit with a meaningful message
git commit -m "feat: prepare for production deployment"

# Push to remote repository
git push origin main
```

### 1.2 Verify Build Locally

```bash
# Install dependencies (if not already done)
npm install

# Run production build
npm run build

# Expected output: ✓ Compiled successfully in ~9s
```

### 1.3 Update Production Environment Variables

Update the X_REDIRECT_URI in your `.env.local` to match your Vercel deployment domain:

```
X_REDIRECT_URI=https://your-app.vercel.app/api/x/callback
```

---

## Step 2: Create Vercel Project

### 2.1 Import Repository

1. Go to https://vercel.com/new
2. Click "Continue with GitHub" (or your Git provider)
3. Search for your repository name: `x-outreach-saas`
4. Click "Import"

### 2.2 Configure Project Settings

| Setting | Value |
|---------|-------|
| **Project Name** | `x-outreach-saas` |
| **Framework** | Next.js |
| **Root Directory** | `.` (project root) |
| **Build Command** | `npm run build` |
| **Output Directory** | `.next` |
| **Install Command** | `npm install` |

---

## Step 3: Configure Environment Variables

### 3.1 Add Production Environment Variables

In Vercel dashboard → Project Settings → Environment Variables:

#### Public Variables (Client-side)
```
NEXT_PUBLIC_SUPABASE_URL = https://hxltapyufbuuwetpqqoj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY = sb_publishable_XU5HvcdOtryxJjAbVNfP6Q_3r-iVagE
NEXT_PUBLIC_X_CLIENT_ID = cXVXQWt5YzFkUGxlalgwTmVDeUc6MTpjaQ
```

#### Secret Variables (Server-side only)
```
SUPABASE_SERVICE_ROLE_KEY = sb_secret_Y0nu5p3UNpigxIKpAkOIWg_65PJFrLV
X_CLIENT_SECRET = DD6ZGaLLSSEWg7AGZ6r8E7IgXoe99C7R5I6qPYysWbn_RfUDfl
X_REDIRECT_URI = https://x-outreach-saas.vercel.app/api/x/callback
X_API_KEY = ykmtvJHFVjsW6aUX6nyMmYKfG
X_API_SECRET = ql0s4nsOIhdDZcgpJ1myhsnYZJwl0dJkMTbMTGQF90UDHQQeZ0
X_BEARER_TOKEN = AAAAAAAAAAAAAAAAAAAAACM7%2BAEAAAAA9XQOadGtL6wDhquTN8Xnwv%2FAvqM%3D3swznNSbWK6y56ylWyTIyPofemxLtPG76GVINtEhz4qU6CG198
```

### 3.2 Set Environment for All Deployments

- ✅ **Production:** All variables enabled
- ⚠️ **Preview:** Same as production (for testing branches)
- ⚠️ **Development:** May differ from production

### 3.3 Update X OAuth Redirect URI

After your first deployment:

1. Note your Vercel deployment URL (e.g., `https://x-outreach-saas.vercel.app`)
2. Update `X_REDIRECT_URI` in Vercel to: `https://x-outreach-saas.vercel.app/api/x/callback`
3. Update X Developer Dashboard with the same callback URL

---

## Step 4: Deploy

### 4.1 Trigger Initial Deployment

Push a commit to your main branch:

```bash
# Create a simple commit to trigger deployment
echo "# Production Deployment" >> DEPLOYMENT_CHECKLIST.md
git add DEPLOYMENT_CHECKLIST.md
git commit -m "deploy: trigger vercel deployment"
git push origin main
```

**OR** manually deploy via Vercel CLI:

```bash
# Install Vercel CLI (if not already installed)
npm i -g vercel

# Deploy to production
vercel --prod
```

### 4.2 Monitor Deployment

1. Go to Vercel Dashboard → Deployments
2. Watch build progress in real-time
3. Expected build time: ~15-30 seconds
4. Wait for "Ready" status

### 4.3 Access Deployed App

Once deployment completes:

```
https://x-outreach-saas.vercel.app
```

---

## Step 5: Verify Production Deployment

### 5.1 Check Health Endpoint

```bash
curl https://x-outreach-saas.vercel.app/api/health
```

Expected response:
```json
{
  "status": "ok",
  "service": "x-outreach-saas",
  "timestamp": "2026-06-10T15:00:00.000Z"
}
```

### 5.2 Test User Flows

- [ ] Homepage loads correctly
- [ ] Login page renders
- [ ] "Continue with X" button redirects to X OAuth
- [ ] Error messages display gracefully
- [ ] Dashboard loads (redirects to login if not authenticated)

### 5.3 Monitor Deployment Logs

```bash
# View real-time logs
vercel logs x-outreach-saas

# Or in Vercel Dashboard → Deployments → Logs
```

---

## Step 6: Configure Production Monitoring

### 6.1 Enable Vercel Analytics

1. Go to Vercel Dashboard → Project Settings → Analytics
2. Enable Vercel Web Analytics
3. Monitor Core Web Vitals:
   - **LCP (Largest Contentful Paint):** < 2.5s ✅
   - **CLS (Cumulative Layout Shift):** < 0.1 ✅
   - **FID (First Input Delay):** < 100ms ✅

### 6.2 Set Up Error Monitoring

Configure error tracking (choose one):

- **Vercel Error Reports:** Built-in, view in Dashboard
- **Sentry:** https://sentry.io (recommended for detailed error tracking)
- **LogRocket:** https://logrocket.com (session replay + errors)

### 6.3 Configure Email Notifications

1. Vercel Dashboard → Project Settings → Notifications
2. Enable:
   - [ ] Deployment completed
   - [ ] Deployment failed
   - [ ] Production deployment

---

## Step 7: Set Custom Domain (Optional)

### 7.1 Add Custom Domain

1. Vercel Dashboard → Project Settings → Domains
2. Add custom domain: `x-outreach.app`
3. Configure DNS records (follow Vercel's instructions)
4. Wait for SSL certificate provisioning (~2-5 minutes)

### 7.2 Update OAuth Redirect URI

If using custom domain, update:

```
X_REDIRECT_URI = https://x-outreach.app/api/x/callback
```

And register new callback URL in X Developer Dashboard.

---

## Step 8: Configure Automatic Deployments

### 8.1 Branch Deployments

Vercel automatically:
- ✅ Deploys to preview URL on each pull request
- ✅ Deploys to production on merge to `main` branch
- ✅ Cancels deployments for closed PRs

### 8.2 Deploy on-Demand

```bash
# Deploy the current branch
vercel

# Deploy to production
vercel --prod
```

---

## Troubleshooting

### Issue: Deployment Fails with Build Error

**Solution:**
1. Check build logs: Vercel Dashboard → Deployments → Failed Deployment → Logs
2. Common causes:
   - Missing environment variables
   - TypeScript errors
   - Missing dependencies in package.json

### Issue: OAuth Callback Returns 404

**Solution:**
1. Verify `X_REDIRECT_URI` matches exactly
2. Check X Developer Dashboard → App Settings → Callback URLs
3. Ensure callback URL uses HTTPS

### Issue: Database Connection Fails

**Solution:**
1. Verify Supabase credentials in environment variables
2. Check Supabase project is accessible from Vercel's IP range
3. Verify database connection string format

### Issue: High Latency / Slow Pages

**Solution:**
1. Check Vercel Analytics → Core Web Vitals
2. Review Vercel deployment region
3. Optimize images with `next/image` component
4. Reduce bundle size: `npm run build` and check output

---

## Performance Optimization

### Image Optimization
```typescript
import Image from 'next/image'

export default function Logo() {
  return (
    <Image
      src="/logo.png"
      alt="Logo"
      width={100}
      height={100}
      priority // For above-the-fold images
    />
  )
}
```

### Font Optimization
```typescript
import { Inter } from 'next/font/google'

const inter = Inter({ subsets: ['latin'] })

export default function Layout({ children }) {
  return (
    <html className={inter.className}>
      <body>{children}</body>
    </html>
  )
}
```

---

## Rollback Plan

### If Production Issues Occur:

1. **Immediate Rollback:**
   ```bash
   vercel rollback x-outreach-saas
   ```

2. **Or via Vercel Dashboard:**
   - Go to Deployments
   - Find previous working deployment
   - Click "Promote to Production"

3. **Investigation:**
   - Check deployment logs for errors
   - Review recent code changes
   - Check environment variable configuration

---

## Next Steps

### Post-Deployment Tasks

- [ ] Register custom domain (if applicable)
- [ ] Set up monitoring and error tracking
- [ ] Configure email notifications
- [ ] Test all user workflows in production
- [ ] Set up CI/CD pipeline
- [ ] Document deployment procedures for team

### Future Enhancements

- [ ] Implement BullMQ worker for background jobs
- [ ] Add Redis for queue management
- [ ] Set up analytics dashboard
- [ ] Implement real-time campaign tracking
- [ ] Add AI personalization features

---

## References

- **Vercel Docs:** https://vercel.com/docs
- **Next.js Deployment:** https://nextjs.org/docs/deployment
- **Supabase Docs:** https://supabase.com/docs
- **X API Documentation:** https://developer.twitter.com/en/docs/x-api

---

## Support

For deployment issues or questions:

1. Check Vercel Documentation: https://vercel.com/docs
2. Review deployment logs in Vercel Dashboard
3. Check application status at `/api/health` endpoint
4. Contact Vercel support: https://vercel.com/support

---

**Status:** ✅ Application is production-ready for Vercel deployment

**Deployment Date:** [To be filled]

**Deployed URL:** [To be filled]

**Last Updated:** 2026-06-10
