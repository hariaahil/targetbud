-- Account-owned SEO projects. The browser's legacy localStorage list is imported
-- once by the signed-in user's client; rows are never shared between accounts.
create extension if not exists pgcrypto;

create table if not exists public.seo_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null check (
    char_length(domain) between 3 and 253
    and domain = lower(domain)
    and domain !~ '[[:space:]/]'
  ),
  url text not null check (char_length(url) between 8 and 2048),
  created_at timestamptz not null default now(),
  last_opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(settings) = 'object'),
  constraint seo_projects_user_domain_key unique (user_id, domain)
);

create index if not exists seo_projects_user_recent_idx
  on public.seo_projects (user_id, last_opened_at desc, created_at desc);

alter table public.seo_projects enable row level security;

drop policy if exists "Users read own SEO projects" on public.seo_projects;
create policy "Users read own SEO projects"
  on public.seo_projects for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users create own SEO projects" on public.seo_projects;
create policy "Users create own SEO projects"
  on public.seo_projects for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own SEO projects" on public.seo_projects;
create policy "Users update own SEO projects"
  on public.seo_projects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own SEO projects" on public.seo_projects;
create policy "Users delete own SEO projects"
  on public.seo_projects for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.seo_projects from anon;
grant select, insert, update, delete on table public.seo_projects to authenticated;
grant select, insert, update, delete on table public.seo_projects to service_role;
