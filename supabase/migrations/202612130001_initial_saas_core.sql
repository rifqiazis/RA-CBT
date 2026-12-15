-- RA-CBT SaaS foundation
-- Initial multi-tenant schema for Supabase PostgreSQL.
-- IMPORTANT:
-- 1. Apply to a new Supabase project first; do not run against production data blindly.
-- 2. No demo users or school records are created here.
-- 3. Student answer keys are stored separately from question options.
-- 4. Student answer/submission writes are intentionally not exposed directly;
--    implement authenticated server/RPC workflows before enabling exam traffic.

begin;

create extension if not exists pgcrypto;
create schema if not exists private;

-- ---------------------------------------------------------------------------
-- 1. Identity, platform administration, schools and memberships
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text,
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  npsn text unique,
  school_code text not null unique,
  education_levels text[] not null default array[]::text[],
  email text,
  phone text,
  address text,
  city text,
  province text,
  timezone text not null default 'Asia/Jakarta',
  status text not null default 'pending'
    check (status in ('pending', 'trial', 'active', 'suspended', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint schools_education_levels_check
    check (education_levels <@ array['SMP', 'SMA', 'SMK']::text[])
);

create table if not exists public.school_memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('school_admin', 'teacher', 'proctor')),
  status text not null default 'active'
    check (status in ('invited', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  unique (school_id, user_id)
);

create index if not exists school_memberships_user_idx
  on public.school_memberships(user_id, status);
create index if not exists school_memberships_school_role_idx
  on public.school_memberships(school_id, role, status);

-- ---------------------------------------------------------------------------
-- 2. Academic structure and student roster
-- ---------------------------------------------------------------------------

create table if not exists public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, name),
  unique (id, school_id),
  check (ends_on > starts_on)
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  name text not null,
  grade_level smallint not null check (grade_level between 7 and 12),
  homeroom_teacher_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  unique (school_id, academic_year_id, name),
  foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete cascade
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text,
  name text not null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  unique (school_id, name)
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  nisn text not null,
  full_name text not null,
  email text,
  status text not null default 'active'
    check (status in ('active', 'inactive', 'graduated', 'transferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, school_id),
  unique (school_id, nisn)
);

create table if not exists public.student_class_enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null,
  class_id uuid not null,
  academic_year_id uuid not null,
  created_at timestamptz not null default now(),
  unique (student_id, academic_year_id),
  foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete cascade,
  foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete cascade
);

create index if not exists students_school_status_idx
  on public.students(school_id, status);
create index if not exists students_auth_user_idx
  on public.students(auth_user_id);
create index if not exists enrollments_class_year_idx
  on public.student_class_enrollments(school_id, class_id, academic_year_id);

-- ---------------------------------------------------------------------------
-- 3. Question bank and exam content
-- Correct answers are isolated in question_answer_keys. Do not add an
-- is_correct column to question_options: student clients must never fetch keys.
-- ---------------------------------------------------------------------------

create table if not exists public.question_banks (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  subject_id uuid,
  name text not null,
  description text,
  grade_level smallint check (grade_level between 7 and 12),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (subject_id, school_id)
    references public.subjects(id, school_id) on delete restrict
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  question_bank_id uuid,
  subject_id uuid,
  prompt text not null,
  image_path text,
  explanation text,
  difficulty text not null default 'Sedang'
    check (difficulty in ('Mudah', 'Sedang', 'Sulit')),
  topic text,
  question_type text not null default 'multiple_choice'
    check (question_type in ('multiple_choice', 'true_false')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (question_bank_id, school_id)
    references public.question_banks(id, school_id) on delete restrict,
  foreign key (subject_id, school_id)
    references public.subjects(id, school_id) on delete restrict
);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  label text not null,
  content text not null,
  position smallint not null,
  unique (id, question_id),
  unique (question_id, label),
  unique (question_id, position)
);

create table if not exists public.question_answer_keys (
  question_id uuid primary key references public.questions(id) on delete cascade,
  correct_option_id uuid not null,
  updated_at timestamptz not null default now(),
  foreign key (correct_option_id, question_id)
    references public.question_options(id, question_id) on delete cascade
);

create index if not exists questions_school_bank_idx
  on public.questions(school_id, question_bank_id);
create index if not exists questions_subject_idx
  on public.questions(school_id, subject_id);

-- ---------------------------------------------------------------------------
-- 4. Exams, targets, sessions, attempts and responses
-- ---------------------------------------------------------------------------

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null,
  subject_id uuid,
  title text not null,
  description text,
  grade_level smallint check (grade_level between 7 and 12),
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  passing_score numeric(5,2) not null default 75
    check (passing_score between 0 and 100),
  shuffle_questions boolean not null default true,
  shuffle_options boolean not null default true,
  max_attempts smallint not null default 1 check (max_attempts between 1 and 10),
  release_report boolean not null default false,
  release_discussion boolean not null default false,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'open', 'in_progress', 'completed', 'archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (academic_year_id, school_id)
    references public.academic_years(id, school_id) on delete restrict,
  foreign key (subject_id, school_id)
    references public.subjects(id, school_id) on delete restrict,
  check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create table if not exists public.exam_targets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  class_id uuid not null,
  created_at timestamptz not null default now(),
  unique (exam_id, class_id),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  foreign key (class_id, school_id)
    references public.classes(id, school_id) on delete cascade
);

create table if not exists public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  question_id uuid not null,
  position integer not null check (position > 0),
  points numeric(7,2) not null default 1 check (points >= 0),
  unique (exam_id, question_id),
  unique (exam_id, position),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  foreign key (question_id, school_id)
    references public.questions(id, school_id) on delete restrict
);

create table if not exists public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  token_hash text,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'open', 'paused', 'closed')),
  opened_at timestamptz,
  closed_at timestamptz,
  opened_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade
);

create table if not exists public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_session_id uuid not null,
  exam_id uuid not null,
  student_id uuid not null,
  attempt_number smallint not null default 1 check (attempt_number between 1 and 10),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'auto_submitted', 'voided')),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  duration_spent_seconds integer,
  total_score numeric(9,2),
  max_possible_score numeric(9,2),
  score_percentage numeric(5,2),
  is_passed boolean,
  violation_count integer not null default 0 check (violation_count >= 0),
  created_at timestamptz not null default now(),
  unique (exam_id, student_id, attempt_number),
  unique (id, school_id),
  foreign key (exam_session_id, school_id)
    references public.exam_sessions(id, school_id) on delete cascade,
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade
);

create table if not exists public.exam_answers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  attempt_id uuid not null,
  question_id uuid not null,
  selected_option_id uuid,
  is_doubt boolean not null default false,
  answered_at timestamptz not null default now(),
  unique (attempt_id, question_id),
  foreign key (attempt_id, school_id)
    references public.exam_attempts(id, school_id) on delete cascade,
  foreign key (selected_option_id, question_id)
    references public.question_options(id, question_id) on delete restrict
);

create table if not exists public.exam_violation_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  attempt_id uuid not null,
  violation_type text not null
    check (violation_type in ('tab_switch', 'fullscreen_exit', 'context_menu', 'copy_paste', 'other')),
  details text,
  occurred_at timestamptz not null default now(),
  foreign key (attempt_id, school_id)
    references public.exam_attempts(id, school_id) on delete cascade
);

create table if not exists public.exam_item_analyses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  question_id uuid not null,
  total_responses integer not null default 0,
  difficulty_index numeric(6,4),
  discrimination_index numeric(6,4),
  distractor_analysis jsonb not null default '{}'::jsonb,
  analysis_notes text,
  calculated_at timestamptz not null default now(),
  unique (exam_id, question_id),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  foreign key (question_id, school_id)
    references public.questions(id, school_id) on delete restrict
);

create index if not exists exams_school_status_idx
  on public.exams(school_id, status, starts_at);
create index if not exists exam_targets_class_idx
  on public.exam_targets(school_id, class_id, exam_id);
create index if not exists attempts_exam_status_idx
  on public.exam_attempts(school_id, exam_id, status);
create index if not exists attempts_student_idx
  on public.exam_attempts(school_id, student_id, submitted_at desc);
create index if not exists answers_attempt_idx
  on public.exam_answers(school_id, attempt_id);
create index if not exists violations_attempt_idx
  on public.exam_violation_logs(school_id, attempt_id);

-- ---------------------------------------------------------------------------
-- 5. SaaS plans, subscriptions, payment records and audit trail
-- ---------------------------------------------------------------------------

create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_idr bigint not null default 0 check (price_idr >= 0),
  billing_period text not null default 'yearly'
    check (billing_period in ('monthly', 'yearly')),
  max_students integer not null check (max_students > 0),
  max_teachers integer not null check (max_teachers > 0),
  features jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.school_subscriptions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  plan_id uuid not null references public.plans(id) on delete restrict,
  status text not null default 'trial'
    check (status in ('trial', 'active', 'past_due', 'suspended', 'cancelled', 'expired')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  trial_ends_at timestamptz,
  external_customer_id text,
  external_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, school_id)
);

create index if not exists school_subscriptions_current_idx
  on public.school_subscriptions(school_id, status, ends_at desc);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  subscription_id uuid references public.school_subscriptions(id) on delete set null,
  provider text not null,
  provider_reference text,
  amount_idr bigint not null check (amount_idr >= 0),
  currency text not null default 'IDR',
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  paid_at timestamptz,
  raw_event jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists payments_school_created_idx
  on public.payments(school_id, created_at desc);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  school_id uuid references public.schools(id) on delete set null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  resource_type text not null,
  resource_id text,
  metadata jsonb not null default '{}'::jsonb,
  ip_address inet,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_school_created_idx
  on public.audit_logs(school_id, created_at desc);
create index if not exists audit_logs_actor_created_idx
  on public.audit_logs(actor_user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 6. Authorization helpers
-- SECURITY DEFINER helpers are kept in a non-exposed schema and use a fixed
-- search_path. RLS policies call these helpers to avoid recursive policies.
-- ---------------------------------------------------------------------------

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    where pa.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_school_member(
  p_school_id uuid,
  p_roles text[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.school_memberships sm
    where sm.school_id = p_school_id
      and sm.user_id = (select auth.uid())
      and sm.status = 'active'
      and (p_roles is null or sm.role = any (p_roles))
  );
$$;

create or replace function private.is_school_student(p_school_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students s
    where s.school_id = p_school_id
      and s.auth_user_id = (select auth.uid())
      and s.status = 'active'
  );
$$;

create or replace function private.can_access_exam(p_exam_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.exams e
    where e.id = p_exam_id
      and (
        private.is_school_member(
          e.school_id,
          array['school_admin', 'teacher', 'proctor']::text[]
        )
        or (
          e.status in ('scheduled', 'open', 'in_progress', 'completed')
          and exists (
            select 1
            from public.students s
            join public.student_class_enrollments sce
              on sce.student_id = s.id
             and sce.school_id = s.school_id
             and sce.academic_year_id = e.academic_year_id
            join public.exam_targets et
              on et.class_id = sce.class_id
             and et.school_id = e.school_id
             and et.exam_id = e.id
            where s.auth_user_id = (select auth.uid())
              and s.school_id = e.school_id
              and s.status = 'active'
          )
        )
      )
  );
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Enable RLS on every application table
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.schools enable row level security;
alter table public.school_memberships enable row level security;
alter table public.academic_years enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.students enable row level security;
alter table public.student_class_enrollments enable row level security;
alter table public.question_banks enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.exams enable row level security;
alter table public.exam_targets enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_answers enable row level security;
alter table public.exam_violation_logs enable row level security;
alter table public.exam_item_analyses enable row level security;
alter table public.plans enable row level security;
alter table public.school_subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles and platform administrators
create policy "profiles_read_self_or_platform_admin"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or private.is_platform_admin());

create policy "profiles_update_self"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy "platform_admins_read_platform_admins"
on public.platform_admins for select to authenticated
using (private.is_platform_admin());

-- School directory
create policy "schools_read_authorized_users"
on public.schools for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(id)
  or private.is_school_student(id)
);

create policy "schools_platform_admin_manage"
on public.schools for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

-- Memberships
create policy "memberships_read_self_school_admin_or_platform"
on public.school_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "memberships_platform_admin_manage"
on public.school_memberships for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

-- Academic structure
create policy "academic_years_read_school_users"
on public.academic_years for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or exists (
    select 1
    from public.student_class_enrollments sce
    join public.students s on s.id = sce.student_id and s.school_id = sce.school_id
    where sce.academic_year_id = academic_years.id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "academic_years_staff_manage"
on public.academic_years for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "classes_read_school_users"
on public.classes for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or exists (
    select 1
    from public.student_class_enrollments sce
    join public.students s on s.id = sce.student_id and s.school_id = sce.school_id
    where sce.class_id = classes.id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "classes_school_admin_manage"
on public.classes for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "subjects_read_school_users"
on public.subjects for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or private.is_school_student(school_id)
);

create policy "subjects_school_admin_manage"
on public.subjects for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

-- Student records
create policy "students_read_staff_or_self"
on public.students for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or auth_user_id = (select auth.uid())
);

create policy "students_school_admin_manage"
on public.students for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "enrollments_read_staff_or_self"
on public.student_class_enrollments for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1 from public.students s
    where s.id = student_class_enrollments.student_id
      and s.school_id = student_class_enrollments.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "enrollments_school_admin_manage"
on public.student_class_enrollments for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

-- Question bank and content
create policy "question_banks_staff_read"
on public.question_banks for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create policy "question_banks_teachers_manage"
on public.question_banks for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create policy "questions_staff_or_exam_participant_read"
on public.questions for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1 from public.exam_questions eq
    where eq.question_id = questions.id
      and private.can_access_exam(eq.exam_id)
  )
);

create policy "questions_teachers_manage"
on public.questions for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create policy "options_staff_or_exam_participant_read"
on public.question_options for select to authenticated
using (
  exists (
    select 1
    from public.questions q
    where q.id = question_options.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher', 'proctor']::text[])
        or exists (
          select 1 from public.exam_questions eq
          where eq.question_id = q.id
            and private.can_access_exam(eq.exam_id)
        )
      )
  )
);

create policy "options_teachers_manage"
on public.question_options for all to authenticated
using (
  exists (
    select 1 from public.questions q
    where q.id = question_options.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher']::text[])
      )
  )
)
with check (
  exists (
    select 1 from public.questions q
    where q.id = question_options.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher']::text[])
      )
  )
);

-- This table is intentionally visible only to authorized school staff/admins.
-- Never grant students SELECT access to correct_option_id.
create policy "answer_keys_staff_only"
on public.question_answer_keys for select to authenticated
using (
  exists (
    select 1 from public.questions q
    where q.id = question_answer_keys.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher']::text[])
      )
  )
);

create policy "answer_keys_teachers_manage"
on public.question_answer_keys for all to authenticated
using (
  exists (
    select 1 from public.questions q
    where q.id = question_answer_keys.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher']::text[])
      )
  )
)
with check (
  exists (
    select 1 from public.questions q
    where q.id = question_answer_keys.question_id
      and (
        private.is_platform_admin()
        or private.is_school_member(q.school_id, array['school_admin', 'teacher']::text[])
      )
  )
);

-- Exams and class targeting
create policy "exams_read_school_staff_or_target_student"
on public.exams for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or private.can_access_exam(id)
);

create policy "exams_teachers_manage"
on public.exams for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create policy "exam_targets_staff_or_participant_read"
on public.exam_targets for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or private.can_access_exam(exam_id)
);

create policy "exam_targets_teachers_manage"
on public.exam_targets for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create policy "exam_questions_staff_or_participant_read"
on public.exam_questions for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id)
  or private.can_access_exam(exam_id)
);

create policy "exam_questions_teachers_manage"
on public.exam_questions for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

-- Proctors/staff can manage session metadata. Students interact with attempts
-- through authenticated server workflows/RPCs, not direct table writes.
create policy "exam_sessions_staff_read"
on public.exam_sessions for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
);

create policy "exam_sessions_admin_proctor_manage"
on public.exam_sessions for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
);

create policy "attempts_staff_or_owner_read"
on public.exam_attempts for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1 from public.students s
    where s.id = exam_attempts.student_id
      and s.school_id = exam_attempts.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

-- No direct INSERT/UPDATE/DELETE policy for exam_attempts, exam_answers or
-- violation logs. Add audited RPCs after validating identity/session/attempt
-- ownership and grading on the server.

create policy "answers_staff_or_owner_read"
on public.exam_answers for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.exam_attempts ea
    join public.students s on s.id = ea.student_id and s.school_id = ea.school_id
    where ea.id = exam_answers.attempt_id
      and ea.school_id = exam_answers.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "violations_staff_or_owner_read"
on public.exam_violation_logs for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.exam_attempts ea
    join public.students s on s.id = ea.student_id and s.school_id = ea.school_id
    where ea.id = exam_violation_logs.attempt_id
      and ea.school_id = exam_violation_logs.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "item_analyses_school_staff_read"
on public.exam_item_analyses for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

-- Plans, subscriptions and payments
create policy "plans_authenticated_read"
on public.plans for select to authenticated
using (true);

create policy "plans_platform_admin_manage"
on public.plans for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy "subscriptions_platform_or_school_admin_read"
on public.school_subscriptions for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "subscriptions_platform_admin_manage"
on public.school_subscriptions for all to authenticated
using (private.is_platform_admin())
with check (private.is_platform_admin());

create policy "payments_platform_or_school_admin_read"
on public.payments for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin']::text[])
);

create policy "audit_logs_platform_or_school_admin_read"
on public.audit_logs for select to authenticated
using (
  private.is_platform_admin()
  or (
    school_id is not null
    and private.is_school_member(school_id, array['school_admin']::text[])
  )
);

-- Audit log inserts and payment/subscription mutations are server-only.
-- The service_role key must never be shipped to browser code.

-- Create a profile automatically when a Supabase Auth user is created.
-- Profile data is minimal; role and school membership are assigned separately.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      nullif(new.email, ''),
      'Pengguna RA-CBT'
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function private.handle_new_auth_user();

commit;
