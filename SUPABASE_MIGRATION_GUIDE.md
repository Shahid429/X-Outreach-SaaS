# Supabase Migration Guide

## Step 1: Apply the Migration

Go to your Supabase project and run the migration:

1. Open Supabase Dashboard: https://app.supabase.com/
2. Select your project
3. Navigate to **SQL Editor** (left sidebar)
4. Click **+ New Query**
5. Paste the migration from `supabase/migrations/add_campaign_id_to_leads.sql`:

```sql
ALTER TABLE leads ADD COLUMN campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;

CREATE INDEX idx_leads_campaign_id ON leads(campaign_id);

UPDATE leads l
SET campaign_id = (
  SELECT c.id 
  FROM campaigns c 
  WHERE c.user_id = l.user_id 
  ORDER BY c.created_at ASC 
  LIMIT 1
)
WHERE campaign_id IS NULL;
```

6. Click **Run** button
7. Verify: Should show "Success" and "No rows returned"

## Step 2: Verify the Schema

After migration, verify the change:

1. Go to **Table Editor** (left sidebar)
2. Click on **leads** table
3. Check columns - you should see:
   - ✅ `campaign_id` (uuid, foreign key to campaigns)
   - ✅ Index `idx_leads_campaign_id` created

## Step 3: Test Lead Import with Campaign

After schema is updated:

1. Open app: http://localhost:3001/login
2. Connect an X account if not already connected
3. Go to Dashboard
4. Create a campaign:
   - **Campaign name**: "Test Campaign"
   - **Message template**: "Hello {{display_name}}"
   - **CSV leads**: 
     ```
     username,display_name,x_url
     testuser,Test User,https://x.com/testuser
     ```
5. Verify:
   - Campaign created successfully
   - Leads imported and linked to campaign
   - Dashboard metrics update

## Troubleshooting

**Q: Error "column campaign_id already exists"**
A: Migration already applied. Skip Step 1 and proceed to Step 2 verification.

**Q: Leads not appearing after import**
A: Ensure:
1. X account is connected
2. CSV format is correct (username, display_name, x_url)
3. Check Supabase logs for errors

**Q: "foreign key constraint fails"**
A: Ensure campaign exists before importing leads. Create campaign first, then add leads.

---

✅ After completing these steps, the campaign-based workflow is ready!
