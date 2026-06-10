-- Fix: Allow users to have multiple X accounts
-- Remove unique constraint on x_user_id from users table
-- Users table should NOT enforce uniqueness on x_user_id since one user can have multiple X accounts

-- Create new migration for multiple X accounts support
alter table users drop constraint if exists users_x_user_id_key;

-- Ensure x_accounts table has the composite unique constraint (already exists, but being explicit)
-- This allows multiple X accounts per user, but only one of each specific x_user_id per user
alter table x_accounts drop constraint if exists x_accounts_user_id_x_user_id_key;
alter table x_accounts add constraint x_accounts_user_id_x_user_id_key unique(user_id, x_user_id);
