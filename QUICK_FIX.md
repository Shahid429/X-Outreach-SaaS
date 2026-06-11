# 🚀 Fix Guide: Campaign Start & Lead Fetch Errors

## Current Status
✅ Campaign creation working  
❌ Campaign start failing with "Failed to start campaign"  
❌ Lead fetch failing with "Failed to fetch leads"

## Root Cause
**Missing database migration**: The `leads` table is missing the `campaign_id` column needed to link leads to campaigns.

## Quick Fix (5 minutes)

### Step 1: Go to Supabase
https://app.supabase.com → Select "X Outreach" project

### Step 2: SQL Editor
Click **SQL Editor** → Click **+ New Query**

### Step 3: Paste This Migration

```sql
ALTER TABLE leads ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON leads(campaign_id);

ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS message_template text DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sender_account_id uuid REFERENCES x_accounts(id) ON DELETE SET NULL;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS schedule_at timestamptz;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_sender_account_id ON campaigns(sender_account_id);
```

### Step 4: Click Run
Wait for ✅ "Success. No rows returned"

### Step 5: Test
1. Go to http://localhost:3000/dashboard/campaigns
2. Click **New Campaign**
3. Create campaign with name, message, and 1-2 leads in CSV format
4. Click **Start** - Should work now!

## What Changed in Code
- ✅ Better error messages (now shows what actually failed)
- ✅ Error logging for debugging (check `npm run dev` terminal)
- ✅ Improved error handling in start endpoint

## Column Requirements

### Leads Table (Now Has)
- `campaign_id` ← NEW (links lead to campaign)
- `username`, `x_user_id`, `display_name`
- `status`, `failure_reason`

### Campaigns Table (Now Has)
- `message_template` ← NEW (stores DM template)
- `sender_account_id` ← NEW (which account sends)
- `schedule_at` ← NEW (for scheduling)
- `updated_at` ← NEW (for tracking updates)

## Error Details (Check Terminal)

If you get an error, look at the `npm run dev` terminal output. It will show:

```
[POST /api/campaigns/{id}/start] Lead fetch error: {
  code: '42703',
  message: 'column "campaign_id" does not exist'
}
```

This means the migration wasn't applied. Run the SQL again.

## Expected Behavior After Fix

**Before**: ❌ Error: "Failed to start campaign"  
**After**: ✅ Status changes to "Running", jobs queued

**Before**: ❌ "No leads found for this campaign"  
**After**: ✅ Leads loaded, DMs queued to send

---

**File**: Check [CAMPAIGN_START_FIX.md](./CAMPAIGN_START_FIX.md) for detailed troubleshooting!
