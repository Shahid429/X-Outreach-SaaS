-- Add campaign_type column to campaigns table
ALTER TABLE campaigns 
ADD COLUMN campaign_type text NOT NULL DEFAULT 'template' 
CHECK (campaign_type IN ('template', 'custom_message'));

-- Add custom_sms column to leads table
ALTER TABLE leads 
ADD COLUMN custom_sms text;

-- Add index on campaign_type for query performance
CREATE INDEX idx_campaigns_campaign_type ON campaigns(campaign_type);
