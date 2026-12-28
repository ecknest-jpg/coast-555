-- COAST 555: private activity storage for one authenticated user.
-- Run once in Supabase SQL Editor. Row Level Security is enabled.
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null,
  activity_date date not null,
  name text not null default 'Fietstraining',
  sport text not null default 'cycling',
  distance_km numeric(10,2) not null default 0 check (distance_km >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  avg_hr integer check (avg_hr is null or avg_hr between 1 and 250),
  avg_power integer check (avg_power is null or avg_power >= 0),
  max_hr integer check (max_hr is null or max_hr between 1 and 250),
  elevation_gain_m numeric(10,1) check (elevation_gain_m is null or elevation_gain_m >= 0),
  source text not null default 'manual',
  external_id text,
  notes text,
  extra jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index if not exists activities_user_date_idx
  on public.activities (user_id, activity_date desc);

alter table public.activities enable row level security;

drop policy if exists "Users can read their own activities" on public.activities;
create policy "Users can read their own activities"
  on public.activities for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own activities" on public.activities;
create policy "Users can insert their own activities"
  on public.activities for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own activities" on public.activities;
create policy "Users can update their own activities"
  on public.activities for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own activities" on public.activities;
create policy "Users can delete their own activities"
  on public.activities for delete
  using (auth.uid() = user_id);

-- Do not create a service-role key in the browser.
-- The app will use only the project's publishable/anon key plus Supabase Auth.
