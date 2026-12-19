-- Phase 7: preserve SEO row ownership while allowing Postgres to evaluate
-- auth.uid() once per statement instead of once per candidate row.
-- This is a policy-only performance change; it does not alter table data,
-- grants, roles, or the existing authorization predicates.

begin;

drop policy if exists "Users insert own SEO history" on public.seo_audit_history;
create policy "Users insert own SEO history"
  on public.seo_audit_history
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users read own SEO history" on public.seo_audit_history;
create policy "Users read own SEO history"
  on public.seo_audit_history
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users read own GBP connection" on public.seo_gbp_connections;
create policy "Users read own GBP connection"
  on public.seo_gbp_connections
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users read own rank history" on public.seo_rank_history;
create policy "Users read own rank history"
  on public.seo_rank_history
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users manage own report subscriptions" on public.seo_report_subscriptions;
create policy "Users manage own report subscriptions"
  on public.seo_report_subscriptions
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage own tracked keywords" on public.seo_tracked_keywords;
create policy "Users manage own tracked keywords"
  on public.seo_tracked_keywords
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

commit;
