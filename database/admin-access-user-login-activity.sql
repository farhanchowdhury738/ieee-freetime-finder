-- Run once in Supabase SQL Editor. This is separate from student activity.
create table if not exists public.admin_access_user_login_activity (
  id bigint generated always as identity primary key,
  access_user_id bigint not null references public.admin_access_users(id) on delete cascade,
  user_name text not null,
  ip_address text,
  browser text,
  device text,
  user_agent text,
  login_time timestamptz not null default now(),
  logout_time timestamptz,
  logout_reason text check (logout_reason in ('manual', 'automatic')),
  constraint admin_access_login_logout_consistent check (
    (logout_time is null and logout_reason is null)
    or (logout_time is not null and logout_reason is not null)
  )
);

create index if not exists admin_access_user_login_activity_user_idx
  on public.admin_access_user_login_activity(access_user_id, login_time desc);
create index if not exists admin_access_user_login_activity_open_idx
  on public.admin_access_user_login_activity(login_time desc) where logout_time is null;

alter table public.admin_access_user_login_activity enable row level security;
grant select, insert, update on table public.admin_access_user_login_activity to service_role;
