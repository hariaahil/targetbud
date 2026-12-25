-- Store each manual Kwinside domain-keyword discovery run as an immutable snapshot.
-- Only the authenticated Insights server (service_role) can read or write these rows.
create table if not exists public.seo_domain_keyword_discovery (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  domain text not null check (
    domain = lower(domain)
    and length(domain) between 3 and 253
    and domain !~ '(^|[.])(localhost|local|internal|test|invalid|example|onion|arpa)$'
  ),
  search_engine_id integer not null default 1 check (search_engine_id > 0),
  provider text not null default 'Kwinside' check (provider = 'Kwinside'),
  keywords jsonb not null default '[]'::jsonb check (jsonb_typeof(keywords) = 'array'),
  total_available integer check (total_available is null or total_available >= 0),
  provider_credits_used numeric check (provider_credits_used is null or provider_credits_used >= 0),
  provider_credits_remaining numeric check (provider_credits_remaining is null or provider_credits_remaining >= 0),
  fetched_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists seo_domain_keyword_discovery_latest_idx
  on public.seo_domain_keyword_discovery (user_id, domain, search_engine_id, fetched_at desc);
alter table public.seo_domain_keyword_discovery enable row level security;
revoke all on table public.seo_domain_keyword_discovery from public, anon, authenticated;
grant select, insert, update, delete on table public.seo_domain_keyword_discovery to service_role;
comment on table public.seo_domain_keyword_discovery is
  'Immutable, user-scoped snapshots of the top five Kwinside Google organic keywords. Server-only access.';
