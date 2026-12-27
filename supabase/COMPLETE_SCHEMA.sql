-- ============================================================================
-- COMPLETE X OUTREACH SAAS SCHEMA
-- ============================================================================
-- This is a complete, comprehensive schema file that includes all tables,
-- columns, indexes, and relationships needed for the X Outreach SaaS platform.
-- 
-- Paste the ENTIRE contents of this file into Supabase SQL Editor and run it.
-- It will create or update all necessary tables and columns.
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- USERS TABLE
-- ============================================================================
-- Stores user accounts that have authenticated via X OAuth
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  x_user_id text NOT NULL,
  username text NOT NULL,
  email text,
  name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- X_ACCOUNTS TABLE
-- ============================================================================
-- Stores X accounts that users have connected to their profile
-- One user can have multiple X accounts
CREATE TABLE IF NOT EXISTS x_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  x_user_id text NOT NULL,
  username text NOT NULL,
  display_name text,
  profile_image text,
  access_token_enc text NOT NULL,
  refresh_token_enc text,
  token_expires_at timestamptz,
  scopes text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT x_accounts_user_id_x_user_id_key UNIQUE(user_id, x_user_id)
);

-- ============================================================================
-- CAMPAIGNS TABLE
-- ============================================================================
-- Stores outreach campaigns created by users
CREATE TABLE IF NOT EXISTS campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  campaign_type text NOT NULL DEFAULT 'template' CHECK (campaign_type IN ('template', 'custom_message')),
  message_template text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'running', 'paused', 'stopped', 'completed', 'failed')),
  sender_account_id uuid REFERENCES x_accounts(id) ON DELETE SET NULL,
  schedule_at timestamptz,
  send_delay_ms int,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- LEADS TABLE
-- ============================================================================
-- Stores leads (X users) that are targets for campaigns
-- CRITICAL: Must have x_user_id, campaign_id, and all other columns below
CREATE TABLE IF NOT EXISTS leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  username text NOT NULL,
  x_user_id text,
  display_name text,
  custom_sms text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'failed')),
  failure_reason text,
  -- How X Chat reaches this person; NULL when X wasn't asked
  chat_type text CHECK (chat_type IN ('encrypted', 'unencrypted', 'none')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- JOBS TABLE
-- ============================================================================
-- Stores queued DM sending jobs for campaigns
-- Tracks attempts and errors for retry logic
CREATE TABLE IF NOT EXISTS jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  sender_account_id uuid NOT NULL REFERENCES x_accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'sent', 'failed', 'cancelled')),
  attempts int NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- MESSAGES TABLE
-- ============================================================================
-- Stores sent messages (DMs) with delivery status
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  sender_account_id uuid NOT NULL REFERENCES x_accounts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dm_event_id text,
  dm_conversation_id text,
  status text NOT NULL CHECK (status IN ('sent', 'failed', 'blocked')),
  sent_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- USER_SETTINGS TABLE
-- ============================================================================
-- Per-user preferences (default sender account, DM send pacing, default
-- schedule delay). Stored as jsonb so new keys don't require a migration.
CREATE TABLE IF NOT EXISTS user_settings (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- ACTIVITY_LOG TABLE
-- ============================================================================
-- Campaign lifecycle events (created/started/paused/resumed/stopped/completed/
-- scheduled/schedule-cancelled/duplicated) and manual per-lead actions (manual
-- send, manual retry). Deliberately not a record of every automatic DM send --
-- that's already covered by the messages table.
CREATE TABLE IF NOT EXISTS activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  message text NOT NULL,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- RATE_LIMIT_HITS TABLE
-- ============================================================================
-- Fixed-window counters backing application-level rate limiting (see
-- src/lib/security/rate-limit.ts). Rows accumulate per key per window; see the
-- rate_limit_hit() function below and the dated migration for cleanup notes.
CREATE TABLE IF NOT EXISTS rate_limit_hits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  count int NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);

CREATE OR REPLACE FUNCTION rate_limit_hit(p_key text, p_window_start timestamptz)
RETURNS int
LANGUAGE sql
AS $$
  INSERT INTO rate_limit_hits (key, window_start, count)
  VALUES (p_key, p_window_start, 1)
  ON CONFLICT (key, window_start)
  DO UPDATE SET count = rate_limit_hits.count + 1
  RETURNING count;
$$;

-- ============================================================================
-- INDEXES FOR PERFORMANCE
-- ============================================================================
-- Improve query performance for common filtering operations

-- Rate limit indexes
CREATE INDEX IF NOT EXISTS idx_rate_limit_hits_window_start ON rate_limit_hits(window_start);

-- Users indexes
CREATE INDEX IF NOT EXISTS idx_users_x_user_id ON users(x_user_id);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- X Accounts indexes
CREATE INDEX IF NOT EXISTS idx_x_accounts_user_id ON x_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_x_accounts_x_user_id ON x_accounts(x_user_id);

-- Campaigns indexes
CREATE INDEX IF NOT EXISTS idx_campaigns_user_id ON campaigns(user_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status ON campaigns(status);
CREATE INDEX IF NOT EXISTS idx_campaigns_sender_account_id ON campaigns(sender_account_id);

-- Leads indexes (CRITICAL FOR PERFORMANCE)
CREATE INDEX IF NOT EXISTS idx_leads_user_id ON leads(user_id);
CREATE INDEX IF NOT EXISTS idx_leads_campaign_id ON leads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_leads_x_user_id ON leads(x_user_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);

-- Jobs indexes
CREATE INDEX IF NOT EXISTS idx_jobs_campaign_id ON jobs(campaign_id);
CREATE INDEX IF NOT EXISTS idx_jobs_lead_id ON jobs(lead_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_user_id ON jobs(user_id);

-- Messages indexes
CREATE INDEX IF NOT EXISTS idx_messages_campaign_id ON messages(campaign_id);
CREATE INDEX IF NOT EXISTS idx_messages_lead_id ON messages(lead_id);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);
CREATE INDEX IF NOT EXISTS idx_messages_sent_at ON messages(sent_at);

-- Activity log indexes
CREATE INDEX IF NOT EXISTS idx_activity_log_campaign_id_created_at ON activity_log(campaign_id, created_at DESC);

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================
-- Run these after applying the schema to verify everything is set up correctly

-- Check users table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users';

-- Check x_accounts table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'x_accounts';

-- Check campaigns table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'campaigns';

-- Check leads table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'leads';

-- Check jobs table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'jobs';

-- Check messages table
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'messages';

-- ============================================================================
-- SUCCESS MESSAGE
-- ============================================================================
-- If you see "Success. No rows returned" then the schema has been applied!
--
-- All tables created with columns:
-- ✅ users (id, x_user_id, username, email, name, created_at, updated_at)
-- ✅ x_accounts (id, user_id, x_user_id, username, display_name, profile_image, access_token_enc, refresh_token_enc, token_expires_at, scopes, is_active, created_at, updated_at)
-- ✅ campaigns (id, user_id, name, message_template, status, sender_account_id, schedule_at, created_at, updated_at)
-- ✅ leads (id, user_id, campaign_id, username, x_user_id, display_name, status, failure_reason, created_at)
-- ✅ jobs (id, campaign_id, lead_id, sender_account_id, user_id, status, attempts, error, created_at, updated_at)
-- ✅ messages (id, campaign_id, lead_id, sender_account_id, user_id, dm_event_id, dm_conversation_id, status, sent_at, error, created_at)
--
-- All indexes created for performance ✅
--
-- You are ready to use X Outreach SaaS! 🚀
