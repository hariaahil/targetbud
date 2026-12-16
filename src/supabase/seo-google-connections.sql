-- Multi-account Google OAuth connections and per-project property mappings.
-- Existing single-account connections are copied forward; the legacy table is retained for rollback.
create extension if not exists pgcrypto;

-- Retain/create the original table so this migration works on both fresh and upgraded projects.
create table if not exists public.seo_google_connections (
  user_id uuid not null references auth.users(id) on delete cascade,
  service text not null check (service in ('analytics','searchConsole')),
  account_email text not null default '',
  refresh_token_encrypted text not null,
  scope text not null,
  selected_account text,
  selected_property text,
  updated_at timestamptz not null default now(),
  primary key (user_id, service)
);
alter table public.seo_google_connections enable row level security;
revoke all on public.seo_google_connections from anon, authenticated;

create table if not exists public.seo_google_connections_v2 (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  service text not null check (service in ('analytics','searchConsole')),
  account_email text not null,
  refresh_token_encrypted text not null,
  scope text not null,
  updated_at timestamptz not null default now(),
  constraint seo_google_connections_v2_user_service_email_key unique (user_id, service, account_email)
);

create table if not exists public.seo_google_project_properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_key text not null check (project_key = lower(project_key)),
  service text not null check (service in ('analytics','searchConsole')),
  connection_id uuid not null references public.seo_google_connections_v2(id) on delete cascade,
  selected_account text,
  selected_property text not null,
  updated_at timestamptz not null default now(),
  constraint seo_google_project_properties_user_project_service_key unique (user_id, project_key, service)
);

create index if not exists seo_google_connections_v2_user_service_idx
  on public.seo_google_connections_v2(user_id, service);
create index if not exists seo_google_project_properties_user_project_idx
  on public.seo_google_project_properties(user_id, project_key);

alter table public.seo_google_connections_v2 enable row level security;
alter table public.seo_google_project_properties enable row level security;
revoke all on public.seo_google_connections_v2 from anon, authenticated;
revoke all on public.seo_google_project_properties from anon, authenticated;

-- Preserve current users' existing OAuth grants and property selections.
insert into public.seo_google_connections_v2
  (user_id, service, account_email, refresh_token_encrypted, scope, updated_at)
select user_id, service, coalesce(nullif(account_email,''), 'legacy-' || user_id::text || '@targetbud.invalid'),
       refresh_token_encrypted, scope, updated_at
from public.seo_google_connections
on conflict (user_id, service, account_email) do nothing;

insert into public.seo_google_project_properties
  (user_id, project_key, service, connection_id, selected_account, selected_property, updated_at)
select legacy.user_id, lower(regexp_replace(split_part(coalesce(legacy.selected_property,''), '/', 3), '^www\.', '')),
       legacy.service, modern.id, legacy.selected_account, legacy.selected_property, legacy.updated_at
from public.seo_google_connections legacy
join public.seo_google_connections_v2 modern
  on modern.user_id = legacy.user_id and modern.service = legacy.service
 and modern.account_email = coalesce(nullif(legacy.account_email,''), 'legacy-' || legacy.user_id::text || '@targetbud.invalid')
where nullif(legacy.selected_property,'') is not null
  and split_part(coalesce(legacy.selected_property,''), '/', 3) <> ''
on conflict (user_id, project_key, service) do nothing;
