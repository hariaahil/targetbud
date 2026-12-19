-- Monthly provider usage caps for paid SERP integrations.
-- The table and RPC are service-role only; browser clients cannot reserve or inspect usage.
create table if not exists public.seo_serp_monthly_usage (
  provider text not null check (provider in ('brightdata','serpapi','searxng')),
  month_start date not null,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (provider, month_start)
);
alter table public.seo_serp_monthly_usage enable row level security;
revoke all on table public.seo_serp_monthly_usage from anon, authenticated;
grant all on table public.seo_serp_monthly_usage to service_role;

create or replace function public.reserve_seo_serp_monthly_usage(
  p_provider text,
  p_month_start date,
  p_limit integer
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare reserved boolean;
begin
  if p_provider not in ('brightdata','serpapi','searxng') or p_limit < 1 or p_limit > 100000 then
    return false;
  end if;
  insert into public.seo_serp_monthly_usage(provider, month_start, request_count)
  values (p_provider, p_month_start, 0)
  on conflict (provider, month_start) do nothing;
  update public.seo_serp_monthly_usage
  set request_count = request_count + 1, updated_at = now()
  where provider = p_provider and month_start = p_month_start and request_count < p_limit
  returning true into reserved;
  return coalesce(reserved, false);
end;
$$;
revoke all on function public.reserve_seo_serp_monthly_usage(text,date,integer) from public, anon, authenticated;
grant execute on function public.reserve_seo_serp_monthly_usage(text,date,integer) to service_role;
