# Quick Start: Deploy to Vercel in 5 Minutes

## ⚡ 5-Minute Deployment Guide

### Step 1: Verify Local Build (30 seconds)
```bash
npm run build
# Expected: ✓ Compiled successfully in 9.1s
```

### Step 2: Commit & Push Code (1 minute)
```bash
git add .
git commit -m "deploy: ready for vercel"
git push origin main
```

### Step 3: Create Vercel Project (2 minutes)
1. Go to https://vercel.com/new
2. Click "Continue with GitHub"
3. Select repository: `x-outreach-saas`
4. Click "Import"
5. Keep default settings
6. Click "Deploy"

### Step 4: Configure Environment Variables (1 minute)
In Vercel Dashboard → Settings → Environment Variables → Add:

**Public Variables:**
```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
NEXT_PUBLIC_X_CLIENT_ID
```

**Secret Variables:**
```
SUPABASE_SERVICE_ROLE_KEY
X_CLIENT_SECRET
X_REDIRECT_URI=https://your-app.vercel.app/api/x/callback
X_API_KEY
X_API_SECRET
X_BEARER_TOKEN
```

### Step 5: Verify Deployment (30 seconds)
1. Wait for deployment to complete
2. Click "Visit" to open deployed app
3. Test `/api/health` endpoint:
   ```
   https://your-app.vercel.app/api/health
   # Expected: {"status":"ok",...}
   ```

✅ **Done! Your app is live on Vercel**

---

## 📌 Important: Update X OAuth

After deployment:

1. Note your Vercel URL from deployment dashboard
2. Go to X Developer Console
3. Update Callback URL: `https://your-app.vercel.app/api/x/callback`
4. Update `X_REDIRECT_URI` in Vercel environment variables
5. Re-deploy (push an empty commit or click "Redeploy" in Vercel)

---

## 🔍 Verify Deployment Succeeded

### Health Check
```bash
curl https://your-app.vercel.app/api/health
# Should return: {"status":"ok","service":"x-outreach-saas","timestamp":"..."}
```

### Open App
```
https://your-app.vercel.app
# Should show: Login page with "Continue with X" button
```

### Check Logs
```bash
vercel logs x-outreach-saas
# Should show: No recent errors
```

---

## 🆘 If Something Goes Wrong

### Deployment Failed?
1. Check Vercel Dashboard → Deployments
2. Click failed deployment
3. Scroll to "Build Logs" section
4. Look for error messages
5. Common issues: missing env vars, typos, network issues

### Fix & Redeploy
```bash
# Fix the issue in code or Vercel settings
# Then push a new commit:
git add .
git commit -m "fix: deployment issue"
git push origin main
```

### Rollback to Previous Version
```bash
# In Vercel Dashboard → Deployments
# Click previous successful deployment
# Click "Promote to Production"
```

---

## 📊 What Happens Next

### Real-Time Deployment Progress
- ✅ Git push received
- ✅ Build starts (usually <1 minute)
- ✅ Build completes
- ✅ Deployment created
- ✅ App live on vercel.app domain

### After Deployment
- App auto-scales based on traffic
- Automatic SSL/TLS certificate
- CDN distributes globally
- Vercel handles maintenance

---

## 💡 Pro Tips

1. **Use GitHub Auto-Deployments**
   - Every push to `main` → auto-deploys
   - No manual steps needed
   - Rollback with one click

2. **Test Before Pushing**
   ```bash
   npm run build  # Always do this first
   npm run dev    # Test locally
   ```

3. **Monitor After Deploy**
   - First 24 hours: Check logs hourly
   - First week: Monitor error rate
   - Use Vercel Analytics dashboard

4. **Security**
   - Never hardcode secrets
   - Use Vercel's encrypted env vars
   - Rotate secrets periodically

---

## 🎯 Deployment Checklist

- [ ] Build passes locally: `npm run build`
- [ ] Code committed: `git add . && git commit`
- [ ] Code pushed: `git push origin main`
- [ ] Vercel project created
- [ ] Environment variables configured
- [ ] X redirect URI matches
- [ ] Deployment complete
- [ ] Health endpoint responds
- [ ] App loads in browser
- [ ] X OAuth integration tested

---

## 📞 Need Help?

- **Vercel:** https://vercel.com/support
- **Documentation:** See DEPLOYMENT_GUIDE.md
- **Status Page:** https://www.vercelstatus.com/

---

**Status:** ✅ Ready to Deploy  
**Expected Time:** 5 minutes  
**Difficulty:** Easy (automated)
