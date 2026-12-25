-- Shared daily cap for the single Kwinside API key used by Insights.
create table if not exists public.seo_kwinside_daily_usage (
  usage_date date primary key,
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.seo_kwinside_daily_usage enable row level security;
revoke all on table public.seo_kwinside_daily_usage from public, anon, authenticated;
grant select, insert, update on table public.seo_kwinside_daily_usage to service_role;

create or replace function public.reserve_kwinside_daily_request(
  p_usage_date date,
  p_limit integer
) returns boolean
language plpgsql
set search_path = ''
as $$
declare reserved boolean;
begin
  if p_limit < 1 or p_limit > 1000 then return false; end if;
  insert into public.seo_kwinside_daily_usage(usage_date, request_count)
  values (p_usage_date, 0)
  on conflict (usage_date) do nothing;
  update public.seo_kwinside_daily_usage
  set request_count = request_count + 1, updated_at = now()
  where usage_date = p_usage_date and request_count < p_limit
  returning true into reserved;
  return coalesce(reserved, false);
end;
$$;
revoke all on function public.reserve_kwinside_daily_request(date, integer) from public, anon, authenticated;
grant execute on function public.reserve_kwinside_daily_request(date, integer) to service_role;
