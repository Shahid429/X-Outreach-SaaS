# Complete Migration Guide - Fix Campaign Start & Lead Fetch Errors

## Problem
When you click "Start" on a campaign, you get:
- ❌ "Failed to start campaign" 
- ❌ "Failed to fetch leads"

## Root Cause
The `leads` table is missing the `campaign_id` column, which is needed to:
1. Associate leads with specific campaigns
2. Query leads when starting a campaign
3. Link leads to campaign jobs and messages

## Solution: Apply Missing Database Migrations

### Step 1: Open Supabase SQL Editor
1. Go to https://app.supabase.com/
2. Select your **X Outreach** project
3. Click **SQL Editor** in the left sidebar
4. Click **+ New Query** button

### Step 2: Copy the Complete Migration

Paste this SQL into the editor:

```sql
-- Complete Schema Update Migration
-- This migration adds all missing columns needed for full campaign functionality
-- Apply this in Supabase SQL Editor to fix "Failed to start campaign" and "Failed to fetch leads"

-- 1. Add campaign_id to leads table (if not already exists)
ALTER TABLE leads ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;

-- 2. Create index on leads.campaign_id for faster queries
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON leads(campaign_id);

-- 3. Ensure campaigns table has all required columns
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS message_template text DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sender_account_id uuid REFERENCES x_accounts(id) ON DELETE SET NULL;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS schedule_at timestamptz;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- 4. Create indexes on campaigns table for better performance
CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_sender_account_id ON campaigns(sender_account_id);
```

### Step 3: Execute the Migration
1. Click the **Run** button
2. Wait for the success message ✅
3. You should see: "Success. No rows returned"

### Step 4: Verify the Changes
1. Click **Table Editor** in the left sidebar
2. Click on the **leads** table
3. Scroll right to verify you see these columns:
   - ✅ `campaign_id` (uuid)
   - `username` (text)
   - `x_user_id` (text)
   - `display_name` (text)
   - `status` (text)
   - `failure_reason` (text)

4. Click on the **campaigns** table
5. Verify these columns exist:
   - ✅ `message_template` (text)
   - ✅ `sender_account_id` (uuid)
   - ✅ `schedule_at` (timestamptz)
   - ✅ `updated_at` (timestamptz)

## Testing After Migration

### Test 1: Create a Campaign with Leads
1. Go to http://localhost:3000/dashboard/campaigns
2. Click **"New Campaign"**
3. Fill in:
   - **Campaign name**: "Test Campaign"
   - **Message template**: "Hi {{display_name}}, checking in!"
   - **CSV leads**: 
     ```
     username,display_name
     elonmusk,Elon Musk
     ```
4. Click **"Create campaign with leads"**
5. ✅ Should see: "Campaign created! 1 leads imported."

### Test 2: Start the Campaign
1. Click **"Start"** button on the campaign row
2. ✅ Should complete successfully without errors
3. ✅ Status should change from "Draft" to "Running"
4. ✅ Check terminal logs for: "Campaign started" message

### Test 3: View Campaign Details
1. Click **"View"** on the campaign
2. ✅ Should see campaign details load
3. ✅ Should show message template
4. ✅ Should show analytics (leads, sent, failed, pending)
5. ✅ Should show per-lead tracking

## Troubleshooting

### If you still get "Failed to fetch leads" error:

**Check 1: Verify migration was applied**
- Go to Supabase Table Editor
- Click on "leads" table
- Scroll right - do you see `campaign_id` column?
- If NOT: The migration didn't apply. Try again from Step 2.

**Check 2: Verify leads have campaign_id values**
- In Table Editor, click "leads" table
- Look at rows - do they have values in `campaign_id` column?
- If empty: New leads should get campaign_id when imported. Old leads may need manual update.

**Check 3: Check browser console for errors**
- Open DevTools (F12)
- Click Console tab
- Try starting a campaign again
- Look for error messages with details

**Check 4: Check server logs**
- Look at terminal running `npm run dev`
- Should see logs like: `[POST /api/campaigns/{id}/start] Lead fetch error:`
- Error details will help diagnose the issue

### If campaign creation fails:

**Check**: Do you have an X account connected?
- Go to /dashboard/accounts
- Should see at least 1 X account listed
- If none: Go to login, connect your X account first

**Check**: Is sender_account_id set?
- When creating campaign, you should see dropdown to select which X account to send from
- Make sure one is selected

### If "No leads found for this campaign":

**Reason**: Either:
1. You didn't paste leads CSV in the creation form
2. CSV format was invalid
3. Migration not fully applied

**Fix**:
1. Create a new campaign
2. Make sure to fill in the CSV leads section with format: `username,display_name`
3. One row per lead, minimum 1 lead
4. Click "Create campaign with leads"

## Key Changes Made

### Database Schema
- ✅ Added `campaign_id` column to `leads` table
- ✅ Added `message_template` column to `campaigns` table  
- ✅ Added `sender_account_id` column to `campaigns` table
- ✅ Added `schedule_at` column to `campaigns` table
- ✅ Added `updated_at` column to `campaigns` table

### Code Improvements  
- ✅ Better error logging in campaign start endpoint
- ✅ Detailed error messages with debugging info
- ✅ Improved error handling in campaigns page UI

## Next Steps After Migration

1. ✅ Create test campaigns with leads
2. ✅ Start campaigns and verify status changes
3. ✅ Monitor job queue for DM sending (background workers)
4. ✅ Track message delivery and replies
5. ✅ View analytics dashboard

---

**Need Help?** Check the terminal logs (`npm run dev` output) for detailed error messages. They now include debugging info to help identify what's wrong!
