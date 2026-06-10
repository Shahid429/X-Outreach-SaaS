create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  x_user_id text not null,
  username text not null,
  email text,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists x_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  x_user_id text not null,
  username text not null,
  display_name text,
  profile_image text,
  access_token_enc text not null,
  refresh_token_enc text,
  token_expires_at timestamptz,
  scopes text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, x_user_id)
);

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  campaign_id uuid references campaigns(id) on delete cascade,
  username text not null,
  x_user_id text,
  display_name text,
  status text not null default 'pending' check (status in ('pending', 'resolved', 'failed')),
  failure_reason text,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  name text not null,
  message_template text not null,
  status text not null default 'draft' check (status in ('draft','queued','running','paused','completed','failed')),
  sender_account_id uuid references x_accounts(id) on delete set null,
  schedule_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists jobs (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  sender_account_id uuid not null references x_accounts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts int not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  sender_account_id uuid not null references x_accounts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  dm_event_id text,
  dm_conversation_id text,
  status text not null check (status in ('sent','failed','blocked')),
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references campaigns(id) on delete cascade,
  lead_id uuid not null references leads(id) on delete cascade,
  sender_account_id uuid not null references x_accounts(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  dm_conversation_id text,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique(user_id, campaign_id, lead_id, sender_account_id)
);
