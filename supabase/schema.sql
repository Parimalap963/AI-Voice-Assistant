-- =============================================================================
-- JARVIS — Intelligent Multilingual Voice Assistant
-- Supabase PostgreSQL Schema with Row Level Security (RLS)
--
-- Run this script in the Supabase SQL Editor (or via Supabase CLI migrations).
-- Raw microphone recordings are NEVER stored permanently by default.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Profiles table
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 120),
  preferred_language text not null default 'en-IN' check (char_length(preferred_language) <= 16),
  created_at timestamptz not null default now()
);

-- 2. Conversations table
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New Conversation' check (char_length(title) between 1 and 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Messages table (transcripts only — no raw audio blobs)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null check (char_length(content) between 1 and 8000),
  language text not null default 'en-IN' check (char_length(language) <= 16),
  created_at timestamptz not null default now()
);

-- 4. User preferences table
create table if not exists public.user_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  preference_key text not null check (char_length(preference_key) between 1 and 80),
  preference_value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_preferences_user_key_unique unique (user_id, preference_key)
);

-- =============================================================================
-- Safe idempotent migrations for pre-existing partial tables
-- (Does not drop tables or delete any existing data.)
-- =============================================================================

alter table public.conversations
  add column if not exists updated_at timestamptz not null default now();

alter table public.messages
  add column if not exists language text not null default 'en-IN';

-- Indexes for fast lookups
create index if not exists idx_conversations_user_updated
  on public.conversations (user_id, updated_at desc);

create index if not exists idx_messages_conversation_created
  on public.messages (conversation_id, created_at asc);

create index if not exists idx_user_preferences_user
  on public.user_preferences (user_id);

-- Automatically create a profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, preferred_language)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, 'Guest'), '@', 1)),
    'en-IN'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep conversations.updated_at synchronized when a message is inserted
create or replace function public.touch_conversation_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
     set updated_at = now()
   where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists on_message_inserted_touch_conversation on public.messages;
create trigger on_message_inserted_touch_conversation
  after insert on public.messages
  for each row execute function public.touch_conversation_updated_at();

-- =============================================================================
-- Row Level Security (RLS)
-- Users can strictly access and modify only their own records.
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.user_preferences enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Conversations policies
drop policy if exists "conversations_select_own" on public.conversations;
create policy "conversations_select_own"
  on public.conversations for select
  using (auth.uid() = user_id);

drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own"
  on public.conversations for insert
  with check (auth.uid() = user_id);

drop policy if exists "conversations_update_own" on public.conversations;
create policy "conversations_update_own"
  on public.conversations for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "conversations_delete_own" on public.conversations;
create policy "conversations_delete_own"
  on public.conversations for delete
  using (auth.uid() = user_id);

-- Messages policies (verified against parent conversation owner)
drop policy if exists "messages_select_own" on public.messages;
create policy "messages_select_own"
  on public.messages for select
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own"
  on public.messages for insert
  with check (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_own"
  on public.messages for delete
  using (
    exists (
      select 1
      from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

-- User preferences policies
drop policy if exists "user_preferences_select_own" on public.user_preferences;
create policy "user_preferences_select_own"
  on public.user_preferences for select
  using (auth.uid() = user_id);

drop policy if exists "user_preferences_insert_own" on public.user_preferences;
create policy "user_preferences_insert_own"
  on public.user_preferences for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_preferences_update_own" on public.user_preferences;
create policy "user_preferences_update_own"
  on public.user_preferences for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_preferences_delete_own" on public.user_preferences;
create policy "user_preferences_delete_own"
  on public.user_preferences for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- Table-level GRANTs (fixes PostgreSQL 42501 "permission denied for table ...")
-- Least privilege: anon has NO access; authenticated is strictly gated by RLS.
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

revoke all on public.profiles from anon;
revoke all on public.conversations from anon;
revoke all on public.messages from anon;
revoke all on public.user_preferences from anon;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;

grant all on public.profiles to service_role;
grant all on public.conversations to service_role;
grant all on public.messages to service_role;
grant all on public.user_preferences to service_role;

-- Refresh PostgREST schema cache so new tables/columns are visible immediately
notify pgrst, 'reload schema';
