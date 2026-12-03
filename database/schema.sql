-- FreeTime Finder database schema (run in Supabase SQL Editor)
create extension if not exists pgcrypto;

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  student_id text not null unique,
  role text not null check (role in ('volunteer','lead_volunteer','executive')),
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  course_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.course_schedules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  day text not null check (day in ('Saturday','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday')),
  start_time time not null,
  end_time time not null,
  constraint valid_class_time check (start_time >= time '08:00' and end_time <= time '17:00' and start_time < end_time)
);

create index if not exists courses_student_id_idx on public.courses(student_id);
create index if not exists schedules_course_id_day_idx on public.course_schedules(course_id, day);

-- Tables are accessed only through the server API using the service-role key.
-- Never expose SUPABASE_SERVICE_ROLE_KEY in browser code.
alter table public.students enable row level security;
alter table public.courses enable row level security;
alter table public.course_schedules enable row level security;

-- No public policies are intentionally created. The service role bypasses RLS.
