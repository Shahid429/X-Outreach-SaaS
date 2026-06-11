# Complete Setup: Make Campaigns Fully Working

## What You Need To Do

You have successfully created campaigns, but to make them **fully working**, you need to:

1. **Apply database migrations** (add missing columns)
2. **Test campaign creation with leads**
3. **Start campaigns and track DMs**

---

## Step-by-Step Instructions

### STEP 1️⃣: Apply Database Migration (3 minutes)

**Open Supabase SQL Editor:**
- Go to https://app.supabase.com
- Select your "X Outreach" project  
- Click **SQL Editor** in left sidebar
- Click **+ New Query** button

**Copy & Paste This SQL:**

```sql
-- Add campaign_id to leads table
ALTER TABLE leads ADD COLUMN IF NOT EXISTS campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON leads(campaign_id);

-- Ensure campaigns table has all columns
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS message_template text DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sender_account_id uuid REFERENCES x_accounts(id) ON DELETE SET NULL;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS schedule_at timestamptz;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Create performance indexes
CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_sender_account_id ON campaigns(sender_account_id);
```

**Click: Run**
- Wait for green checkmark ✅
- Message will say "Success. No rows returned"

✅ **Migration Complete!**

---

### STEP 2️⃣: Verify Database Changes (1 minute)

**Check Leads Table:**
- Click **Table Editor** in sidebar
- Click **leads** table
- Scroll right → Should see `campaign_id` column ✅

**Check Campaigns Table:**
- Click **campaigns** table  
- Scroll right → Should see:
  - `message_template` ✅
  - `sender_account_id` ✅
  - `schedule_at` ✅
  - `updated_at` ✅

---

### STEP 3️⃣: Refresh Your App (30 seconds)

1. Go to http://localhost:3000/dashboard/campaigns
2. Press `F5` to refresh
3. You should still see your campaigns table

---

### STEP 4️⃣: Create a Test Campaign with Leads (2 minutes)

**On Campaigns Page:**
1. Click **"New Campaign"** button
2. Fill in:
   - **X Account**: Select your connected X account
   - **Campaign Name**: `Test Outreach`
   - **Message Template**: 
     ```
     Hi {{display_name}},
     
     I'm reaching out because I think we could collaborate!
     ```
   - **CSV Leads** (paste this):
     ```
     username,display_name
     elonmusk,Elon Musk
     pmarca,Marc Andreessen
     ```
3. Click **"Create campaign with leads"**

**Expected Result:**
```
✅ Campaign created! 2 leads imported.
```

---

### STEP 5️⃣: Start the Campaign (1 minute)

**Back on Campaigns Page:**
1. Find your "Test Outreach" campaign row
2. Click **"Start"** button
3. Wait for it to complete

**Expected Result:**
- ✅ Status changes from "Draft" → "Running"
- ✅ No error alert
- ✅ Campaign starts successfully

**If You Get Error:**
- Check terminal (`npm run dev` output)
- Look for error message
- See TROUBLESHOOTING section below

---

### STEP 6️⃣: View Campaign Details (1 minute)

1. Click **"View"** button on the campaign
2. Should see:
   - ✅ Campaign name and status
   - ✅ Message template displayed
   - ✅ Analytics (Total Leads, Sent, Failed, etc.)
   - ✅ Per-Lead Tracking table with your leads
   - ✅ Message History section

---

### STEP 7️⃣: Monitor DM Sending (Ongoing)

In terminal running `npm run dev`, you'll see:
```
[Campaign Worker] Processing lead: elonmusk
[Campaign Worker] DM sent to: elonmusk via X API
[Campaign Worker] Message queued for: pmarca
```

Check campaign details page - analytics will update:
- 📊 Sent count increases
- 📧 Per-lead status changes to "sent"
- 💬 Reply tracking starts

---

## Testing Workflow

### Full End-to-End Test (10 minutes)

```
1. Create Campaign with Leads
   ↓
2. Start Campaign (jobs queued)
   ↓
3. Monitor DM Sending (terminal logs)
   ↓
4. View Analytics (campaign details page)
   ↓
5. Check Per-Lead Tracking (see status, sent_at, replies)
   ↓
6. Track Replies (when X users respond)
```

---

## Troubleshooting

### ❌ Error: "Failed to start campaign"

**Check 1: Migration Applied?**
- Go to Supabase → Table Editor → leads table
- Scroll right → See `campaign_id` column?
- If NO: Re-run the migration SQL

**Check 2: Campaign Has Leads?**
- Click "View" on campaign
- Check "Per-Lead Tracking" section
- Should show at least 1 lead
- If empty: Campaign created but leads import failed

**Check 3: X Account Connected?**
- Go to /dashboard/accounts
- Should see at least 1 account
- If none: Connect X account first

**Check 4: Campaign Status?**
- On campaigns page, check Status column
- Should be "Draft" before starting
- If already "Running": Can't start again, it's already running

### ❌ Error: "Failed to fetch leads"

**Cause**: `campaign_id` column doesn't exist in leads table

**Fix**: 
1. Go to Supabase SQL Editor
2. Run the migration again
3. Verify `campaign_id` column exists in leads table

### ❌ Campaign creation shows: "Campaign created! 0 leads imported"

**Problem**: CSV parsing failed or no leads extracted

**Fix CSV Format:**
```
❌ WRONG (spacing):
username  ,  display_name
john , John Doe

✅ RIGHT (no extra spaces):
username,display_name
john,John Doe
```

**Minimum Required:**
- At least 1 row of leads
- Format: `username,display_name` (headers required)
- No extra blank lines
- No extra spaces around commas

### ✅ Check Terminal for Detailed Errors

When something goes wrong, the terminal running `npm run dev` will show:

```
[GET /api/campaigns/xyz/start] Lead fetch error: {
  code: '42703',
  message: 'column "campaign_id" does not exist'
}
```

This tells you exactly what failed and why!

---

## What Each Column Does

### Leads Table
- `campaign_id` → Links lead to which campaign
- `username` → X username (extracted from URL)
- `x_user_id` → X internal ID (resolved from API)
- `status` → pending/resolved/failed
- `display_name` → Lead's display name

### Campaigns Table  
- `message_template` → DM template with {{variables}}
- `sender_account_id` → Which X account sends DMs
- `schedule_at` → When to send (future feature)
- `updated_at` → Last status change time

### Jobs Table (Auto-created)
- Records queued DM jobs
- Tracks retry attempts
- Stores error messages

---

## Next Steps

After everything is working:

1. **Test with Real Leads**: Import actual usernames you want to reach
2. **Monitor Responses**: Check campaign details for replies
3. **Refine Template**: Update message template if needed
4. **Scale Campaign**: Start with 10-20 leads, then scale up
5. **Track Analytics**: View dashboard to see metrics

---

## Files Reference

- **Migration File**: `supabase/migrations/complete_schema_update.sql`
- **Start Endpoint**: `src/app/api/campaigns/[id]/start/route.ts`
- **Campaign Detail**: `src/app/dashboard/campaigns/[id]/page.tsx`
- **Campaigns Page**: `src/app/dashboard/campaigns/page.tsx`

---

**You're almost there! Apply the migration and test the workflow!** 🚀
