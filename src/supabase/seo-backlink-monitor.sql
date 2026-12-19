-- Phase 2: historical backlink monitoring. Additive and isolated from SiteForge tables.
create table if not exists public.seo_backlink_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null check (char_length(domain) between 3 and 253),
  frequency text not null default 'manual' check (frequency in ('manual','daily','weekly')),
  active boolean not null default true,
  alerts_enabled boolean not null default true,
  last_checked_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,domain)
);
create index if not exists seo_backlink_projects_due_idx on public.seo_backlink_projects(active,next_run_at) where frequency <> 'manual';
create index if not exists seo_backlink_projects_user_idx on public.seo_backlink_projects(user_id,created_at desc);

create table if not exists public.seo_backlink_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.seo_backlink_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  checked_at timestamptz not null default now(),
  provider text not null default 'DataForSEO',
  summary jsonb not null default '{}'::jsonb,
  links jsonb not null default '[]'::jsonb,
  new_links jsonb not null default '[]'::jsonb,
  missing_from_sample jsonb not null default '[]'::jsonb,
  sample_complete boolean not null default false,
  error text check (error is null or char_length(error) <= 1000)
);
create index if not exists seo_backlink_snapshots_project_date_idx on public.seo_backlink_snapshots(project_id,checked_at desc);
create index if not exists seo_backlink_snapshots_user_date_idx on public.seo_backlink_snapshots(user_id,checked_at desc);

alter table public.seo_backlink_projects enable row level security;
alter table public.seo_backlink_snapshots enable row level security;
drop policy if exists "Users read own backlink projects" on public.seo_backlink_projects;
create policy "Users read own backlink projects" on public.seo_backlink_projects for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users read own backlink snapshots" on public.seo_backlink_snapshots;
create policy "Users read own backlink snapshots" on public.seo_backlink_snapshots for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.seo_backlink_projects from anon;
revoke all on public.seo_backlink_snapshots from anon;
revoke insert, update, delete on public.seo_backlink_projects from authenticated;
revoke insert, update, delete on public.seo_backlink_snapshots from authenticated;
grant select on public.seo_backlink_projects to authenticated;
grant select on public.seo_backlink_snapshots to authenticated;