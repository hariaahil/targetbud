-- Phase 5: agency workspaces and client-specific white-label SEO reporting.
-- Access is mediated by authenticated server APIs using the service role.
create table if not exists public.seo_agencies (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 120),
  logo_url text check (logo_url is null or (char_length(logo_url) <= 2048 and logo_url ~ '^https://')),
  primary_color text not null default '#263323' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.seo_agency_clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.seo_agencies(id) on delete cascade,
  client_name text not null check (char_length(client_name) between 2 and 120),
  domain text not null check (char_length(domain) between 3 and 253),
  contact_email text check (contact_email is null or char_length(contact_email) <= 254),
  report_brand_name text check (report_brand_name is null or char_length(report_brand_name) <= 120),
  report_logo_url text check (report_logo_url is null or (char_length(report_logo_url) <= 2048 and report_logo_url ~ '^https://')),
  report_primary_color text check (report_primary_color is null or report_primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  active boolean not null default true,
  last_report_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, domain)
);
create index if not exists seo_agency_clients_agency_created_idx
  on public.seo_agency_clients (agency_id, created_at desc);
alter table public.seo_agencies enable row level security;
alter table public.seo_agency_clients enable row level security;
drop policy if exists "Agency owners read own workspace" on public.seo_agencies;
create policy "Agency owners read own workspace" on public.seo_agencies
  for select to authenticated using ((select auth.uid()) = owner_user_id);
drop policy if exists "Agency owners read own clients" on public.seo_agency_clients;
create policy "Agency owners read own clients" on public.seo_agency_clients
  for select to authenticated using (
    exists (select 1 from public.seo_agencies a
      where a.id = agency_id and a.owner_user_id = (select auth.uid()))
  );
-- Keep all mutations server-mediated; do not expose these tables to browser writes.
revoke all on public.seo_agencies from anon, authenticated;
revoke all on public.seo_agency_clients from anon, authenticated;
grant select, insert, update, delete on public.seo_agencies to service_role;
grant select, insert, update, delete on public.seo_agency_clients to service_role;
