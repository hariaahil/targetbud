-- Separate, encrypted Google Analytics and Search Console OAuth connections.
-- Apply once before enabling the Worker route. Tokens are written only by the server.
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
