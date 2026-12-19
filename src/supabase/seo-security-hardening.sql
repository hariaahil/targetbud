-- Phase 6: remove unnecessary anonymous execution from an authenticated-only ownership helper.
-- The only RLS policy using this helper targets authenticated inserts.
revoke execute on function public.is_current_user_tenant_owner(uuid) from anon;
