-- Public Organic Keyword Explorer cache.
-- Stores verified Google organic Top 10 ranking checks per (domain, keyword, search_engine, country, device).
-- Server-only access via service_role; never exposed directly to anon or authenticated clients.

create table if not exists public.public_organic_keyword_cache (
  id uuid primary key default gen_random_uuid(),
  domain text not null check (
    domain = lower(domain)
    and char_length(domain) between 3 and 253
    and domain !~ '(^|[.])(localhost|local|internal|test|invalid|example|onion|arpa)$'
  ),
  keyword text not null check (char_length(keyword) between 2 and 160),
  search_engine text not null default 'google' check (search_engine in ('google')),
  country text not null default 'in' check (country ~ '^[a-z]{2}$'),
  device text not null default 'desktop' check (device in ('desktop', 'mobile')),
  position integer check (position is null or position between 1 and 10),
  ranking_url text check (ranking_url is null or char_length(ranking_url) <= 2048),
  matched_domain text check (matched_domain is null or char_length(matched_domain) <= 253),
  checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (domain, keyword, search_engine, country, device)
);

create index if not exists public_organic_keyword_cache_lookup_idx
  on public.public_organic_keyword_cache (domain, search_engine, country, device, checked_at desc);

alter table public.public_organic_keyword_cache enable row level security;
revoke all on table public.public_organic_keyword_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.public_organic_keyword_cache to service_role;

comment on table public.public_organic_keyword_cache is
  'Cached Google organic Top 10 verification results for the public Organic Keyword Explorer. Server-only access.';
