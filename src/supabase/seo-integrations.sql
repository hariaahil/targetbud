-- Optional Google Business Profile OAuth token storage and scheduled report subscriptions.
-- Run after seo-audit-history.sql and seo-tracking.sql.
create table if not exists public.seo_gbp_connections (
 user_id uuid primary key references auth.users(id) on delete cascade,
 refresh_token_encrypted text not null,
 scope text not null default 'business.manage',
 updated_at timestamptz not null default now()
);
alter table public.seo_gbp_connections enable row level security;
drop policy if exists "Users read own GBP connection" on public.seo_gbp_connections;
create policy "Users read own GBP connection" on public.seo_gbp_connections for select to authenticated using (auth.uid()=user_id);
-- No client insert/update/delete policies: token writes are server-side only.
create table if not exists public.seo_report_subscriptions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 email text not null check (char_length(email)<=254),
 domain text not null check (char_length(domain)<=253),
 frequency text not null default 'weekly' check (frequency in ('daily','weekly')),
 active boolean not null default true,
 last_sent_at timestamptz,
 created_at timestamptz not null default now(),
 unique(user_id,email,domain)
);
create index if not exists seo_report_subscriptions_due_idx on public.seo_report_subscriptions(active,frequency,last_sent_at);
alter table public.seo_report_subscriptions enable row level security;
drop policy if exists "Users manage own report subscriptions" on public.seo_report_subscriptions;
create policy "Users manage own report subscriptions" on public.seo_report_subscriptions for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
