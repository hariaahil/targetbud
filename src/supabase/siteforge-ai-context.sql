-- SiteForge AI conversation history and fallback handoff state.
-- Applied to the SiteForge Supabase project on 2026-12-13.
-- All rows are tenant/store scoped and protected by RLS.

create table public.siteforge_ai_sessions (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  store_id uuid not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'New AI build',
  context_summary text not null default '',
  context_state jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'archived')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint siteforge_ai_sessions_store_fk
    foreign key (tenant_id, store_id)
    references public.stores (tenant_id, id) on delete cascade,
  constraint siteforge_ai_sessions_id_tenant_store_key
    unique (id, tenant_id, store_id),
  constraint siteforge_ai_sessions_title_length
    check (char_length(title) between 1 and 120),
  constraint siteforge_ai_sessions_context_state_object
    check (jsonb_typeof(context_state) = 'object')
);

create index siteforge_ai_sessions_store_activity_idx
  on public.siteforge_ai_sessions (tenant_id, store_id, last_message_at desc);
create index siteforge_ai_sessions_creator_idx
  on public.siteforge_ai_sessions (created_by, last_message_at desc);

create table public.siteforge_ai_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  tenant_id uuid not null,
  store_id uuid not null,
  role text not null check (role in ('user', 'assistant', 'system', 'tool')),
  content text not null,
  provider text,
  model text,
  status text not null default 'complete' check (status in ('complete', 'partial', 'failed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint siteforge_ai_messages_session_fk
    foreign key (session_id, tenant_id, store_id)
    references public.siteforge_ai_sessions (id, tenant_id, store_id)
    on delete cascade,
  constraint siteforge_ai_messages_content_length
    check (char_length(content) between 1 and 60000),
  constraint siteforge_ai_messages_metadata_object
    check (jsonb_typeof(metadata) = 'object')
);

create index siteforge_ai_messages_session_created_idx
  on public.siteforge_ai_messages (session_id, created_at asc);

alter table public.siteforge_ai_sessions enable row level security;
alter table public.siteforge_ai_messages enable row level security;

grant select, insert, update, delete on public.siteforge_ai_sessions to authenticated;
grant select, insert on public.siteforge_ai_messages to authenticated;

create policy "SiteForge members read AI sessions"
  on public.siteforge_ai_sessions for select to authenticated
  using (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_sessions.tenant_id
      and m.user_id = (select auth.uid())
  ));

create policy "SiteForge editors create AI sessions"
  on public.siteforge_ai_sessions for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1 from public.tenant_memberships m
      where m.tenant_id = siteforge_ai_sessions.tenant_id
        and m.user_id = (select auth.uid())
        and m.role in ('owner', 'admin', 'manager')
    )
  );

create policy "SiteForge editors update AI sessions"
  on public.siteforge_ai_sessions for update to authenticated
  using (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_sessions.tenant_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'manager')
  ))
  with check (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_sessions.tenant_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'manager')
  ));

create policy "SiteForge owners delete AI sessions"
  on public.siteforge_ai_sessions for delete to authenticated
  using (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_sessions.tenant_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  ));

create policy "SiteForge members read AI messages"
  on public.siteforge_ai_messages for select to authenticated
  using (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_messages.tenant_id
      and m.user_id = (select auth.uid())
  ));

create policy "SiteForge editors add AI messages"
  on public.siteforge_ai_messages for insert to authenticated
  with check (exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = siteforge_ai_messages.tenant_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin', 'manager')
  ));
