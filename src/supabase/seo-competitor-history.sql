-- Phase 3: historical organic competitor intelligence. Additive and isolated from SiteForge tables.
create table if not exists public.seo_competitor_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null check (char_length(domain) between 3 and 253),
  frequency text not null default 'manual' check (frequency in ('manual','daily','weekly')),
  active boolean not null default true,
  alerts_enabled boolean not null default false,
  last_checked_at timestamptz,
  next_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,domain)
);
create index if not exists seo_competitor_projects_due_idx on public.seo_competitor_projects(active,next_run_at) where frequency <> 'manual';
create index if not exists seo_competitor_projects_user_idx on public.seo_competitor_projects(user_id,created_at desc);

create table if not exists public.seo_competitor_snapshots (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.seo_competitor_projects(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  checked_at timestamptz not null default now(),
  provider text not null default 'DataForSEO',
  location_code integer not null default 2356,
  competitors jsonb not null default '[]'::jsonb,
  new_competitors jsonb not null default '[]'::jsonb,
  absent_from_latest_sample jsonb not null default '[]'::jsonb,
  metric_changes jsonb not null default '[]'::jsonb,
  sample_limit integer not null default 20 check (sample_limit between 1 and 100)
);
create index if not exists seo_competitor_snapshots_project_date_idx on public.seo_competitor_snapshots(project_id,checked_at desc);
create index if not exists seo_competitor_snapshots_user_date_idx on public.seo_competitor_snapshots(user_id,checked_at desc);

alter table public.seo_competitor_projects enable row level security;
alter table public.seo_competitor_snapshots enable row level security;
drop policy if exists "Users read own competitor projects" on public.seo_competitor_projects;
create policy "Users read own competitor projects" on public.seo_competitor_projects for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users read own competitor snapshots" on public.seo_competitor_snapshots;
create policy "Users read own competitor snapshots" on public.seo_competitor_snapshots for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.seo_competitor_projects from anon;
revoke all on public.seo_competitor_snapshots from anon;
revoke insert, update, delete on public.seo_competitor_projects from authenticated;
revoke insert, update, delete on public.seo_competitor_snapshots from authenticated;
grant select on public.seo_competitor_projects to authenticated;
grant select on public.seo_competitor_snapshots to authenticated;
grant select, insert, update, delete on public.seo_competitor_projects to service_role;
grant select, insert, update, delete on public.seo_competitor_snapshots to service_role;
