-- One deep crawl per account/IP per UTC day. Only the service role can access this table.
create table if not exists public.seo_deep_audit_usage (
  identity_hash text not null check (identity_hash ~ '^[0-9a-f]{64}$'),
  usage_date date not null,
  created_at timestamptz not null default now(),
  primary key (identity_hash, usage_date)
);
create index if not exists seo_deep_audit_usage_date_idx
  on public.seo_deep_audit_usage (usage_date desc);
alter table public.seo_deep_audit_usage enable row level security;
revoke all on table public.seo_deep_audit_usage from anon, authenticated;
grant all on table public.seo_deep_audit_usage to service_role;
