-- Migration: Add campaign_id to leads table
-- Purpose: Associates leads with campaigns for campaign-based workflow
-- Date: 2026-06-10

ALTER TABLE leads ADD COLUMN campaign_id uuid REFERENCES campaigns(id) ON DELETE CASCADE;

-- Create index for faster queries filtering leads by campaign
CREATE INDEX idx_leads_campaign_id ON leads(campaign_id);

-- Backfill existing leads to associate with their first campaign (if any)
-- This ensures data consistency for existing records
UPDATE leads l
SET campaign_id = (
  SELECT c.id 
  FROM campaigns c 
  WHERE c.user_id = l.user_id 
  ORDER BY c.created_at ASC 
  LIMIT 1
)
WHERE campaign_id IS NULL;
