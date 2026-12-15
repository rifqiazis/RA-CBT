-- RA-CBT SaaS Phase 2-4 Extension Migration
-- Adds:
-- 1. Multi-image attachments per question & option (`public.question_assets`) + private `question-assets` storage bucket RLS
-- 2. Offline PWA exam packages, student leases, and idempotent synchronization events
-- 3. Proctor session participant monitoring, attendance, rejoin authorization, announcements & incident escalations
-- 4. Append-only staff audit log insert policy preserving tenant isolation

begin;

-- ---------------------------------------------------------------------------
-- 1. Question Assets (backward-compatible with public.questions.image_path)
-- ---------------------------------------------------------------------------

create table if not exists public.question_assets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  question_id uuid not null,
  option_id uuid,
  storage_bucket text not null default 'question-assets'
    check (storage_bucket = 'question-assets'),
  storage_path text not null unique
    check (split_part(storage_path, '/', 1) = school_id::text),
  mime_type text not null
    check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer not null
    check (byte_size > 0 and byte_size <= 5242880),
  width integer
    check (width is null or (width > 0 and width <= 8192)),
  height integer
    check (height is null or (height > 0 and height <= 8192)),
  sha256_checksum text not null
    check (char_length(sha256_checksum) = 64),
  alt_text text not null default '',
  caption text,
  placement text not null default 'below_prompt'
    check (placement in ('above_prompt', 'below_prompt', 'inline_prompt', 'option')),
  display_order smallint not null default 0
    check (display_order >= 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  foreign key (question_id, school_id)
    references public.questions(id, school_id) on delete cascade,
  foreign key (option_id, question_id)
    references public.question_options(id, question_id) on delete cascade,
  constraint question_assets_option_placement_check
    check (
      (option_id is null and placement <> 'option')
      or (option_id is not null and placement = 'option')
    )
);

create index if not exists question_assets_question_order_idx
  on public.question_assets(school_id, question_id, display_order);

alter table public.question_assets enable row level security;

create policy "question_assets_authorized_read"
on public.question_assets for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.exam_questions eq
    where eq.question_id = question_assets.question_id
      and eq.school_id = question_assets.school_id
      and private.can_access_exam(eq.exam_id)
  )
);

create policy "question_assets_teachers_manage"
on public.question_assets for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

-- Configure private Supabase Storage bucket `question-assets` when `storage` schema is present
do $$
begin
  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'question-assets',
      'question-assets',
      false,
      5242880,
      array['image/jpeg', 'image/png', 'image/webp']::text[]
    )
    on conflict (id) do update
      set public = false,
          file_size_limit = 5242880,
          allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[];

    drop policy if exists "question_assets_storage_staff_write" on storage.objects;
    create policy "question_assets_storage_staff_write"
    on storage.objects for all to authenticated
    using (
      bucket_id = 'question-assets'
      and split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and (
        private.is_platform_admin()
        or private.is_school_member(
          split_part(name, '/', 1)::uuid,
          array['school_admin', 'teacher']::text[]
        )
      )
    )
    with check (
      bucket_id = 'question-assets'
      and split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and (
        private.is_platform_admin()
        or private.is_school_member(
          split_part(name, '/', 1)::uuid,
          array['school_admin', 'teacher']::text[]
        )
      )
    );

    drop policy if exists "question_assets_storage_participant_read" on storage.objects;
    create policy "question_assets_storage_participant_read"
    on storage.objects for select to authenticated
    using (
      bucket_id = 'question-assets'
      and exists (
        select 1
        from public.question_assets qa
        join public.exam_questions eq
          on eq.question_id = qa.question_id
         and eq.school_id = qa.school_id
        where qa.storage_path = storage.objects.name
          and private.can_access_exam(eq.exam_id)
      )
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Proctor Session Enhancements, Attendance, Rejoin & Announcements
-- ---------------------------------------------------------------------------

alter table public.exam_sessions
  add column if not exists room_name text,
  add column if not exists paused_at timestamptz;

alter table public.exam_sessions
  drop constraint if exists exam_sessions_status_check;

alter table public.exam_sessions
  add constraint exam_sessions_status_check
  check (status in ('scheduled', 'open', 'in_progress', 'paused', 'closed'));

create table if not exists public.exam_session_participants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_session_id uuid not null,
  student_id uuid not null,
  attendance_status text not null default 'unknown'
    check (attendance_status in ('unknown', 'present', 'absent', 'excused', 'disqualified')),
  monitoring_status text not null default 'not_started'
    check (monitoring_status in (
      'not_started',
      'ready',
      'in_progress',
      'submitted',
      'offline',
      'pending_sync',
      'synced',
      'suspicious_activity'
    )),
  rejoin_authorized boolean not null default false,
  rejoin_authorized_by uuid references auth.users(id) on delete set null,
  rejoin_authorized_at timestamptz,
  last_activity_at timestamptz,
  last_heartbeat_at timestamptz,
  last_sync_at timestamptz,
  sync_error text,
  proctor_note text,
  updated_at timestamptz not null default now(),
  unique (exam_session_id, student_id),
  foreign key (exam_session_id, school_id)
    references public.exam_sessions(id, school_id) on delete cascade,
  foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade
);

create index if not exists session_participants_session_status_idx
  on public.exam_session_participants(school_id, exam_session_id, monitoring_status);

alter table public.exam_session_participants enable row level security;

create policy "session_participants_staff_or_self_read"
on public.exam_session_participants for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.students s
    where s.id = exam_session_participants.student_id
      and s.school_id = exam_session_participants.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

create policy "session_participants_admin_proctor_manage"
on public.exam_session_participants for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
);

create table if not exists public.exam_session_announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_session_id uuid not null,
  author_user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'announcement'
    check (kind in ('announcement', 'instruction', 'incident_escalation')),
  severity text not null default 'info'
    check (severity in ('info', 'warning', 'critical')),
  message text not null
    check (char_length(trim(message)) between 1 and 2000),
  created_at timestamptz not null default now(),
  foreign key (exam_session_id, school_id)
    references public.exam_sessions(id, school_id) on delete cascade
);

create index if not exists session_announcements_session_created_idx
  on public.exam_session_announcements(school_id, exam_session_id, created_at desc);

alter table public.exam_session_announcements enable row level security;

create or replace function private.can_access_exam_session(
  target_session_id uuid,
  target_school_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.exam_sessions es
    where es.id = target_session_id
      and es.school_id = target_school_id
      and private.can_access_exam(es.exam_id)
  );
$$;

revoke all on function private.can_access_exam_session(uuid, uuid) from public;
grant execute on function private.can_access_exam_session(uuid, uuid) to authenticated;

create policy "session_announcements_read_authorized"
on public.exam_session_announcements for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or (
    kind <> 'incident_escalation'
    and private.can_access_exam_session(exam_session_id, school_id)
  )
);

create policy "session_announcements_admin_proctor_insert"
on public.exam_session_announcements for insert to authenticated
with check (
  author_user_id = (select auth.uid())
  and (
    private.is_platform_admin()
    or private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
  )
);

-- ---------------------------------------------------------------------------
-- 3. Offline Exam Packages, Signed Leases & Idempotent Sync Events
-- ---------------------------------------------------------------------------

create table if not exists public.offline_exam_packages (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  version integer not null default 1 check (version > 0),
  payload_sha256 text not null check (char_length(payload_sha256) = 64),
  asset_count integer not null default 0 check (asset_count >= 0),
  student_safe_payload jsonb not null,
  published_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, school_id),
  unique (exam_id, version),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  constraint offline_package_never_contains_answer_keys_check
    check (
      position('correctOptionId' in student_safe_payload::text) = 0
      and position('correct_option_id' in student_safe_payload::text) = 0
    )
);

alter table public.offline_exam_packages enable row level security;

create policy "offline_packages_staff_or_participant_read"
on public.offline_exam_packages for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or private.can_access_exam(exam_id)
);

create policy "offline_packages_teachers_manage"
on public.offline_exam_packages for all to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
)
with check (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher']::text[])
);

create table if not exists public.offline_attempt_leases (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  exam_id uuid not null,
  exam_session_id uuid,
  package_id uuid not null,
  student_id uuid not null,
  attempt_number smallint not null default 1
    check (attempt_number between 1 and 10),
  idempotency_key text not null unique,
  signature_hmac text not null,
  status text not null default 'prepared'
    check (status in ('prepared', 'started', 'pending_sync', 'synced', 'expired', 'revoked')),
  prepared_at timestamptz not null default now(),
  expires_at timestamptz not null,
  offline_started_at timestamptz,
  offline_submitted_at timestamptz,
  synced_at timestamptz,
  synced_attempt_id uuid,
  clock_drift_seconds integer not null default 0,
  suspicious_flags text[] not null default array[]::text[],
  last_heartbeat_at timestamptz,
  unique (id, school_id),
  unique (exam_id, student_id, attempt_number),
  foreign key (exam_id, school_id)
    references public.exams(id, school_id) on delete cascade,
  foreign key (exam_session_id, school_id)
    references public.exam_sessions(id, school_id) on delete set null,
  foreign key (package_id, school_id)
    references public.offline_exam_packages(id, school_id) on delete restrict,
  foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade,
  check (expires_at > prepared_at)
);

create index if not exists offline_leases_school_status_idx
  on public.offline_attempt_leases(school_id, exam_id, status);

alter table public.offline_attempt_leases enable row level security;

create policy "offline_leases_staff_or_owner_read"
on public.offline_attempt_leases for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.students s
    where s.id = offline_attempt_leases.student_id
      and s.school_id = offline_attempt_leases.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

-- Lease issuance & final synchronization mutations happen strictly through
-- authenticated server routes / RPCs, not unvalidated client table writes.

create table if not exists public.offline_sync_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  lease_id uuid not null,
  student_id uuid not null,
  idempotency_key text not null,
  event_type text not null
    check (event_type in (
      'package_downloaded',
      'attempt_started',
      'heartbeat',
      'sync_succeeded',
      'sync_duplicate_ignored',
      'sync_rejected_expired',
      'sync_failed',
      'rejoin_authorized'
    )),
  status text not null default 'ok'
    check (status in ('ok', 'warning', 'error')),
  client_timestamp timestamptz,
  server_timestamp timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb,
  foreign key (lease_id, school_id)
    references public.offline_attempt_leases(id, school_id) on delete cascade,
  foreign key (student_id, school_id)
    references public.students(id, school_id) on delete cascade
);

create index if not exists offline_sync_events_school_time_idx
  on public.offline_sync_events(school_id, server_timestamp desc);

alter table public.offline_sync_events enable row level security;

create policy "offline_sync_events_staff_or_owner_read"
on public.offline_sync_events for select to authenticated
using (
  private.is_platform_admin()
  or private.is_school_member(school_id, array['school_admin', 'teacher', 'proctor']::text[])
  or exists (
    select 1
    from public.students s
    where s.id = offline_sync_events.student_id
      and s.school_id = offline_sync_events.school_id
      and s.auth_user_id = (select auth.uid())
  )
);

-- ---------------------------------------------------------------------------
-- 4. Append-only Audit Log Policy for Authorized Staff & Proctors
-- ---------------------------------------------------------------------------

create policy "audit_logs_authorized_staff_append"
on public.audit_logs for insert to authenticated
with check (
  actor_user_id = (select auth.uid())
  and (
    private.is_platform_admin()
    or (
      school_id is not null
      and private.is_school_member(
        school_id,
        array['school_admin', 'teacher', 'proctor']::text[]
      )
    )
  )
);

-- Proctors can also read audit logs for their own school's operational actions
drop policy if exists "audit_logs_platform_or_school_admin_read" on public.audit_logs;
create policy "audit_logs_platform_or_school_admin_proctor_read"
on public.audit_logs for select to authenticated
using (
  private.is_platform_admin()
  or (
    school_id is not null
    and private.is_school_member(school_id, array['school_admin', 'proctor']::text[])
  )
);

commit;
