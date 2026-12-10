-- TargetBud SEO Analyzer: durable crawl jobs and recurring schedules.
-- Review and apply only in an explicitly approved non-production environment first.
create table if not exists public.seo_crawl_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  schedule_id uuid,
  idempotency_key text,
  url text not null check (char_length(url) between 8 and 2048),
  page_limit integer not null default 8 check (page_limit in (8,15,25)),
  max_depth integer not null default 1 check (max_depth in (1,2,3)),
  status text not null default 'queued' check (status in ('queued','running','paused','completed','failed','cancelled')),
  progress integer not null default 0 check (progress between 0 and 100),
  stage text not null default 'Queued' check (char_length(stage) <= 80),
  result jsonb,
  error text check (error is null or char_length(error) <= 1000),
  attempts integer not null default 0 check (attempts between 0 and 5),
  max_attempts integer not null default 3 check (max_attempts between 1 and 5),
  worker_token uuid,
  lease_expires_at timestamptz,
  pause_requested boolean not null default false,
  cancel_requested boolean not null default false,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists seo_crawl_jobs_user_created_idx on public.seo_crawl_jobs(user_id,created_at desc);
create index if not exists seo_crawl_jobs_worker_idx on public.seo_crawl_jobs(status,lease_expires_at,created_at);
create unique index if not exists seo_crawl_jobs_idempotency_idx on public.seo_crawl_jobs(user_id,idempotency_key) where idempotency_key is not null;
alter table public.seo_crawl_jobs enable row level security;
drop policy if exists "Users read own SEO crawl jobs" on public.seo_crawl_jobs;
create policy "Users read own SEO crawl jobs" on public.seo_crawl_jobs for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.seo_crawl_jobs from anon;
revoke insert, update, delete on public.seo_crawl_jobs from authenticated;
grant select on public.seo_crawl_jobs to authenticated;

create table if not exists public.seo_crawl_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  url text not null check (char_length(url) between 8 and 2048),
  page_limit integer not null default 8 check (page_limit in (8,15,25)),
  max_depth integer not null default 1 check (max_depth in (1,2,3)),
  frequency text not null check (frequency in ('daily','weekly')),
  active boolean not null default true,
  next_run_at timestamptz not null default now(),
  last_enqueued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists seo_crawl_schedules_due_idx on public.seo_crawl_schedules(active,next_run_at);
create index if not exists seo_crawl_schedules_user_idx on public.seo_crawl_schedules(user_id,created_at desc);
alter table public.seo_crawl_schedules enable row level security;
drop policy if exists "Users read own SEO crawl schedules" on public.seo_crawl_schedules;
create policy "Users read own SEO crawl schedules" on public.seo_crawl_schedules for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.seo_crawl_schedules from anon;
revoke insert, update, delete on public.seo_crawl_schedules from authenticated;
grant select on public.seo_crawl_schedules to authenticated;

do $
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'seo_crawl_jobs_schedule_fk'
      and conrelid = 'public.seo_crawl_jobs'::regclass
  ) then
    alter table public.seo_crawl_jobs
      add constraint seo_crawl_jobs_schedule_fk
      foreign key (schedule_id) references public.seo_crawl_schedules(id) on delete set null;
  end if;
end
$;
