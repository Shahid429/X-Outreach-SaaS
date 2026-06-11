# Database Migration Required

## Issue
The campaigns table in your Supabase database is missing the following columns:
- `message_template` - For storing the DM template
- `sender_account_id` - For storing which X account to send from
- `schedule_at` - For scheduling campaigns
- `updated_at` - For tracking last update time

This is causing:
1. Campaign creation to fail with "Could not find the 'message_template' column" error
2. Campaign detail pages to show "Campaign not found"

## Solution

### Step 1: Open Supabase SQL Editor
1. Go to https://app.supabase.com/
2. Select your project
3. Click **SQL Editor** (left sidebar)
4. Click **+ New Query**

### Step 2: Run the Migration
Copy and paste this SQL into the editor:

```sql
-- Add missing columns to campaigns table
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS message_template text DEFAULT '';
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS sender_account_id uuid REFERENCES x_accounts(id) ON DELETE SET NULL;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS schedule_at timestamptz;
ALTER TABLE campaigns ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_sender_account_id ON campaigns(sender_account_id);
```

### Step 3: Execute
Click **Run** button and wait for success message

### Step 4: Verify
1. Go to **Table Editor** (left sidebar)
2. Click on **campaigns** table
3. Verify the new columns appear:
   - ✅ `message_template`
   - ✅ `sender_account_id`
   - ✅ `schedule_at`
   - ✅ `updated_at`

### Step 5: Test in App
1. Refresh http://localhost:3000/dashboard/campaigns
2. Try creating a new campaign
3. Try clicking "View" on existing campaigns

## What's Fixed
- ✅ Username now shows correctly: @aoarashi__web
- ⏳ Campaign creation (after migration)
- ⏳ Campaign detail pages (after migration)
- ⏳ Campaign start/pause/resume (after migration)
