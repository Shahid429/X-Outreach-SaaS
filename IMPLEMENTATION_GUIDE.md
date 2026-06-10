# X Outreach SaaS - Campaign-Based Implementation Guide

## ✅ Completed Components

### 1. Database Schema Migration
**Files**: `supabase/migrations/add_campaign_id_to_leads.sql`

**Changes**:
- Added `campaign_id uuid` foreign key to leads table
- Created index `idx_leads_campaign_id` for faster queries
- Automatically associates existing leads with their first campaign

**Status**: Migration file created. Ready to apply in Supabase.

---

### 2. Campaign Start Endpoint
**File**: `src/app/api/campaigns/[id]/start/route.ts`

**Workflow**:
```
POST /api/campaigns/:id/start
  ↓
Validate campaign & user
  ↓
Fetch sender account + decrypt token
  ↓
Fetch campaign leads
  ↓
For each lead:
  - Resolve X username (if needed)
  - Generate personalized message
  - Send DM via X API
  - Record message (sent/failed)
  ↓
Update campaign → completed
  ↓
Return results { sent, failed, messages[] }
```

**Error Handling**:
- Campaign not found → 404
- No sender account → 400
- Campaign already started → 400 (cannot restart)
- Token decryption fails → 500
- DM send fails → recorded with error message

**Rate Limiting**:
- 500ms delay between DMs to avoid X API rate limits

---

### 3. X Account Selector Form
**File**: `src/components/campaigns/create-campaign-form.tsx`

**Features**:
- Fetches connected X accounts on mount via `/api/x/accounts`
- Dropdown selector (pre-selects first account)
- Shows warning if no accounts connected
- Passes `senderAccountId` to campaign creation
- CSV textarea for leads import
- Message template with variables: `{{username}}`, `{{display_name}}`

**Form Validation**:
- X account required
- Campaign name required
- Message template required
- CSV optional (can create campaign without leads)

---

### 4. Updated Campaigns Table
**File**: `src/components/campaigns/campaigns-table.tsx`

**Features**:
- Displays campaign status (draft, running, completed, etc.)
- "Start" button for draft campaigns
- Loading state while sending
- Error messages from failed starts
- Auto-refresh after action completes

---

## 🚀 Step-by-Step Setup

### Step 1: Apply Database Migration

See `SUPABASE_MIGRATION_GUIDE.md` for detailed instructions. Quick version:

1. Open Supabase Dashboard: https://app.supabase.com/
2. Go to **SQL Editor**
3. Run the migration from `supabase/migrations/add_campaign_id_to_leads.sql`:

```sql
ALTER TABLE leads ADD COLUMN campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;
CREATE INDEX idx_leads_campaign_id ON leads(campaign_id);
UPDATE leads l SET campaign_id = (SELECT c.id FROM campaigns c WHERE c.user_id = l.user_id ORDER BY c.created_at ASC LIMIT 1) WHERE campaign_id IS NULL;
```

4. Verify the change in **Table Editor** → leads table

### Step 2: Test the Full Workflow

1. **Start dev server**:
   ```bash
   npm run dev
   ```
   App runs at http://localhost:3001

2. **Login & Connect X Account**:
   - Go to http://localhost:3001/login
   - Click "Sign in with X"
   - Complete X OAuth (authorize dm.write, dm.read, etc.)

3. **Create & Start Campaign**:
   - Navigate to Dashboard
   - **Create Campaign** form shows:
     - X Account dropdown (select your account)
     - Campaign name: "Test Campaign"
     - Message template: "Hello {{display_name}}, how are you?"
     - CSV leads: 
       ```
       username,display_name,x_url
       testuser123,Test User,https://x.com/testuser123
       another_user,Another Person,https://x.com/another_user
       ```
   - Click "Create campaign with leads"

4. **Verify Campaign Created**:
   - Campaigns table shows: "Test Campaign" (status: draft)
   - Click "Start" button
   - Watch for messages: "Campaign started and completed"
   - Check Messages table for sent/failed count

5. **Verify Results**:
   - Dashboard metrics update:
     - Total leads imported
     - Messages sent / failed
     - Reply rate
   - Messages table shows delivery status

---

## 📋 API Reference

### Campaign Creation
```typescript
POST /api/campaigns
{
  name: string;
  messageTemplate: string;
  senderAccountId: string; // UUID of connected X account
}
```

### Campaign Start
```typescript
POST /api/campaigns/:id/start

Response:
{
  message: "Campaign started and completed",
  campaign: string; // campaign ID
  results: {
    totalLeads: number;
    sent: number;
    failed: number;
    messages: [
      { leadId, username, status: "sent"|"failed", error? }
    ]
  }
}
```

### Lead Import
```typescript
POST /api/leads/import
{
  csvText: string; // CSV content
  campaignId: string; // UUID of campaign
}
```

### X Accounts
```typescript
GET /api/x/accounts

Response:
{
  accounts: [
    { id, username, display_name, profile_image }
  ]
}
```

---

## 🔧 Configuration Files

### Environment Variables (Already Set)
```env
X_CLIENT_ID=cXVXQWt5YzFkUGxlalgwTmVDeUc6MTpjaQ
X_CLIENT_SECRET=<your_secret>
X_REDIRECT_URI=http://localhost:3001/api/x/callback
NEXT_PUBLIC_SUPABASE_URL=<your_url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your_key>
SUPABASE_SERVICE_ROLE_KEY=<your_key>
```

### Database Schema Updates
- ✅ `leads.campaign_id` - foreign key to campaigns
- ✅ `campaigns.sender_account_id` - foreign key to x_accounts
- ✅ `x_accounts.access_token_enc` - encrypted X OAuth token
- ✅ `messages` table - stores sent DMs with status

---

## ⚠️ Common Issues & Fixes

### "No sender account configured for campaign"
**Cause**: Campaign created without selecting X account in dropdown
**Fix**: Ensure X Account dropdown is filled when creating campaign

### "Campaign already running. Cannot start."
**Cause**: Trying to start a campaign that's not in draft status
**Fix**: Campaigns can only be started once (in draft status)

### "Failed to resolve username"
**Cause**: X username doesn't exist or is private
**Fix**: Verify username exists and user accepts DMs

### "X API error: 429"
**Cause**: Rate limit (too many DMs too fast)
**Fix**: Campaign automatically delays 500ms between sends

### "Token decryption failed"
**Cause**: X OAuth token corrupted in database
**Fix**: Reconnect X account via X Account manager

---

## 🎯 Feature Checklist

✅ Campaign creation with X account selector
✅ CSV lead import integrated with campaign creation
✅ Message template with variable interpolation
✅ Campaign start endpoint (executes immediately)
✅ X username to ID resolution
✅ DM sending via official X API
✅ Message delivery tracking
✅ Campaign status updates (draft → running → completed)
✅ Lead status updates (pending → resolved/failed)
✅ Dashboard metrics (leads, sent, failed, reply rate)
✅ Error handling and logging
✅ Rate limiting (500ms between sends)

---

## 📚 Next Steps (Optional)

### Phase 2 - Enhancements
- [ ] Campaign pause/resume functionality
- [ ] Batch campaign processing (multiple at once)
- [ ] Scheduled campaigns (run at specific time)
- [ ] Webhook for X DM replies → auto-detect conversations
- [ ] AI message personalization

### Phase 3 - Analytics
- [ ] Campaign performance charts
- [ ] Reply detection and tracking
- [ ] A/B testing for message templates
- [ ] Export campaign results

### Phase 4 - Scaling
- [ ] Background job queue (BullMQ)
- [ ] Token refresh automation
- [ ] Multi-tenant rate limiting
- [ ] Webhooks for reply notifications

---

## 🧪 Testing Checklist

- [ ] Database migration runs successfully
- [ ] X account connects without errors
- [ ] X Account dropdown shows connected accounts
- [ ] Campaign creation stores sender_account_id
- [ ] CSV import associates leads with campaign_id
- [ ] Campaign start processes all leads
- [ ] Messages table records sent/failed DMs
- [ ] Dashboard metrics update correctly
- [ ] Error messages display properly
- [ ] Rate limiting delays between DMs work

---

**Status**: ✅ Implementation complete. Ready for testing.
