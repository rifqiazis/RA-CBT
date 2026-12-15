import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import {
  verifyRuntimeProctorActor,
  verifySupabaseProctorAccess,
} from '@/lib/proctor/auth';
import { DEFAULT_SCHOOL_A, DEFAULT_SCHOOL_B } from '@/lib/store';
import {
  verifyRuntimeTeacherAssetActor,
  verifySupabaseTeacherAssetAccess,
} from '@/lib/assets/storage';

const IDS = {
  platformAdmin: '11000000-0000-4000-8000-000000000001',
  schoolAAdmin: '21000000-0000-4000-8000-000000000001',
  schoolATeacher: '21000000-0000-4000-8000-000000000002',
  schoolAProctor: '21000000-0000-4000-8000-000000000003',
  schoolAStudentUser: '21000000-0000-4000-8000-000000000004',
  schoolBAdmin: '31000000-0000-4000-8000-000000000001',
  schoolBTeacher: '31000000-0000-4000-8000-000000000002',
  schoolBProctor: '31000000-0000-4000-8000-000000000003',
  schoolBStudentUser: '31000000-0000-4000-8000-000000000004',

  schoolA: 'aaaa1111-0000-4000-8000-000000000001',
  schoolB: 'bbbb2222-0000-4000-8000-000000000002',

  planPro: '41000000-0000-4000-8000-000000000001',
  yearA: 'aaaa1111-0000-4000-8000-000000000010',
  yearB: 'bbbb2222-0000-4000-8000-000000000010',
  classA: 'aaaa1111-0000-4000-8000-000000000020',
  classB: 'bbbb2222-0000-4000-8000-000000000020',
  subjectA: 'aaaa1111-0000-4000-8000-000000000030',
  subjectB: 'bbbb2222-0000-4000-8000-000000000030',
  studentRecordA: 'aaaa1111-0000-4000-8000-000000000040',
  studentRecordB: 'bbbb2222-0000-4000-8000-000000000040',
  bankA: 'aaaa1111-0000-4000-8000-000000000050',
  bankB: 'bbbb2222-0000-4000-8000-000000000050',
  questionA: 'aaaa1111-0000-4000-8000-000000000060',
  questionB: 'bbbb2222-0000-4000-8000-000000000060',
  optionA1: 'aaaa1111-0000-4000-8000-000000000061',
  optionA2: 'aaaa1111-0000-4000-8000-000000000062',
  optionB1: 'bbbb2222-0000-4000-8000-000000000061',
  optionB2: 'bbbb2222-0000-4000-8000-000000000062',
  examA: 'aaaa1111-0000-4000-8000-000000000070',
  examB: 'bbbb2222-0000-4000-8000-000000000070',
  sessionA: 'aaaa1111-0000-4000-8000-000000000080',
  sessionB: 'bbbb2222-0000-4000-8000-000000000080',
  packageA: 'aaaa1111-0000-4000-8000-000000000085',
  packageB: 'bbbb2222-0000-4000-8000-000000000085',
  leaseA: 'aaaa1111-0000-4000-8000-000000000086',
  leaseB: 'bbbb2222-0000-4000-8000-000000000086',
  assetA: 'aaaa1111-0000-4000-8000-000000000095',
  assetB: 'bbbb2222-0000-4000-8000-000000000095',
};

const VALID_SHA256 = 'a'.repeat(64);

async function runAsAuthenticatedUser<T>(
  db: PGlite,
  userId: string,
  callback: () => Promise<T>
): Promise<T> {
  await db.exec('begin;');
  try {
    await db.query(`select set_config('request.jwt.claim.sub', $1, true);`, [userId]);
    await db.exec('set local role authenticated;');
    const result = await callback();
    await db.exec('commit;');
    return result;
  } catch (err) {
    await db.exec('rollback;');
    throw err;
  }
}

test('PostgreSQL Migration 0002: Proctor restrictions, Question Asset + Storage RLS, and Offline Package answer-key protection', async () => {
  const db = new PGlite({ extensions: { pgcrypto } });

  // 1. Bootstrap minimal Supabase-compatible auth + storage schemas (NOBYPASSRLS)
  await db.exec(`
    create role anon nologin noinherit nobypassrls;
    create role authenticated nologin noinherit nobypassrls;

    create schema if not exists auth;
    create table auth.users (
      id uuid primary key,
      email text unique,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    create schema if not exists storage;
    create table storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null references storage.buckets(id) on delete cascade,
      name text not null,
      owner uuid references auth.users(id),
      created_at timestamptz not null default now(),
      unique (bucket_id, name)
    );
    alter table storage.objects enable row level security;

    grant usage on schema auth to anon, authenticated;
    grant usage on schema storage to anon, authenticated;
    grant select, insert, update, delete on all tables in schema storage to authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);

  // 2. Apply BOTH migrations in chronological order
  const m1Sql = fs.readFileSync(
    path.resolve(import.meta.dirname, '../supabase/migrations/202612130001_initial_saas_core.sql'),
    'utf8'
  );
  const m2Sql = fs.readFileSync(
    path.resolve(
      import.meta.dirname,
      '../supabase/migrations/202612140002_offline_pwa_proctor_and_assets.sql'
    ),
    'utf8'
  );
  await db.exec(m1Sql);
  await db.exec(m2Sql);

  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage, select on all sequences in schema public to authenticated;
  `);

  // Verify RLS is enabled on ALL 31 public tables (25 core + 6 Phase 2-4 tables)
  const rlsCheck = await db.query<{ tablename: string; rowsecurity: boolean }>(`
    select tablename, rowsecurity
    from pg_tables
    where schemaname = 'public'
    order by tablename;
  `);
  assert.equal(rlsCheck.rows.length, 31, 'Expected 31 public tables after migration 0002');
  for (const tbl of rlsCheck.rows) {
    assert.equal(tbl.rowsecurity, true, `RLS must be enabled on public.${tbl.tablename}`);
  }

  // Verify private `question-assets` bucket was provisioned with public = false
  const bucketRow = await db.query<{ id: string; public: boolean; file_size_limit: string }>(
    `select id, public, file_size_limit::text from storage.buckets where id = 'question-assets';`
  );
  assert.equal(bucketRow.rows.length, 1);
  assert.equal(bucketRow.rows[0].public, false, 'question-assets bucket must be private');

  // 3. Seed Auth users, 2 Schools, Teachers, Proctors, Students, Exams & Answer Keys
  await db.query(
    `
    insert into auth.users (id, email, raw_user_meta_data) values
      ($1, 'super@racbt.id', '{"full_name":"Platform Admin"}'::jsonb),
      ($2, 'admin.a@smpn1.sch.id', '{"full_name":"Admin School A"}'::jsonb),
      ($3, 'guru.a@smpn1.sch.id', '{"full_name":"Guru School A"}'::jsonb),
      ($4, 'proktor.a@smpn1.sch.id', '{"full_name":"Proktor School A"}'::jsonb),
      ($5, 'siswa.a@smpn1.sch.id', '{"full_name":"Siswa School A"}'::jsonb),
      ($6, 'admin.b@sman2.sch.id', '{"full_name":"Admin School B"}'::jsonb),
      ($7, 'guru.b@sman2.sch.id', '{"full_name":"Guru School B"}'::jsonb),
      ($8, 'proktor.b@sman2.sch.id', '{"full_name":"Proktor School B"}'::jsonb),
      ($9, 'siswa.b@sman2.sch.id', '{"full_name":"Siswa School B"}'::jsonb);
    `,
    [
      IDS.platformAdmin,
      IDS.schoolAAdmin,
      IDS.schoolATeacher,
      IDS.schoolAProctor,
      IDS.schoolAStudentUser,
      IDS.schoolBAdmin,
      IDS.schoolBTeacher,
      IDS.schoolBProctor,
      IDS.schoolBStudentUser,
    ]
  );

  await db.query(`insert into public.platform_admins (user_id) values ($1);`, [
    IDS.platformAdmin,
  ]);
  await db.query(
    `insert into public.plans (id, code, name, price_idr, billing_period, max_students, max_teachers) values ($1, 'PRO', 'Pro', 5000000, 'yearly', 1000, 75);`,
    [IDS.planPro]
  );

  await db.query(
    `
    insert into public.schools (id, name, npsn, school_code, education_levels, status) values
      ($1, 'SMPN 1 Alpha', '20210001', 'SMPN1-A', array['SMP'], 'active'),
      ($2, 'SMAN 2 Beta', '20530002', 'SMAN2-B', array['SMA'], 'active');
    `,
    [IDS.schoolA, IDS.schoolB]
  );

  await db.query(
    `
    insert into public.school_subscriptions (school_id, plan_id, status) values
      ($1, $3, 'active'),
      ($2, $3, 'active');
    `,
    [IDS.schoolA, IDS.schoolB, IDS.planPro]
  );

  await db.query(
    `
    insert into public.school_memberships (school_id, user_id, role, status) values
      ($1, $3, 'school_admin', 'active'),
      ($1, $4, 'teacher', 'active'),
      ($1, $5, 'proctor', 'active'),
      ($2, $6, 'school_admin', 'active'),
      ($2, $7, 'teacher', 'active'),
      ($2, $8, 'proctor', 'active');
    `,
    [
      IDS.schoolA,
      IDS.schoolB,
      IDS.schoolAAdmin,
      IDS.schoolATeacher,
      IDS.schoolAProctor,
      IDS.schoolBAdmin,
      IDS.schoolBTeacher,
      IDS.schoolBProctor,
    ]
  );

  await db.query(
    `
    insert into public.academic_years (id, school_id, name, starts_on, ends_on, is_active) values
      ($1, $3, '2026/2027', '2026-07-01', '2027-06-30', true),
      ($2, $4, '2026/2027', '2026-07-01', '2027-06-30', true);
    `,
    [IDS.yearA, IDS.yearB, IDS.schoolA, IDS.schoolB]
  );

  await db.query(
    `
    insert into public.classes (id, school_id, academic_year_id, name, grade_level) values
      ($1, $3, $5, 'VIII-A', 8),
      ($2, $4, $6, 'XI-1', 11);
    `,
    [IDS.classA, IDS.classB, IDS.schoolA, IDS.schoolB, IDS.yearA, IDS.yearB]
  );

  await db.query(
    `
    insert into public.subjects (id, school_id, code, name) values
      ($1, $3, 'MAT', 'Matematika'),
      ($2, $4, 'FIS', 'Fisika');
    `,
    [IDS.subjectA, IDS.subjectB, IDS.schoolA, IDS.schoolB]
  );

  await db.query(
    `
    insert into public.students (id, school_id, auth_user_id, nisn, full_name, status) values
      ($1, $3, $5, '0081110001', 'Siswa Alpha', 'active'),
      ($2, $4, $6, '0072220002', 'Siswa Beta', 'active');
    `,
    [
      IDS.studentRecordA,
      IDS.studentRecordB,
      IDS.schoolA,
      IDS.schoolB,
      IDS.schoolAStudentUser,
      IDS.schoolBStudentUser,
    ]
  );

  await db.query(
    `
    insert into public.student_class_enrollments (school_id, student_id, class_id, academic_year_id) values
      ($1, $3, $5, $7),
      ($2, $4, $6, $8);
    `,
    [
      IDS.schoolA,
      IDS.schoolB,
      IDS.studentRecordA,
      IDS.studentRecordB,
      IDS.classA,
      IDS.classB,
      IDS.yearA,
      IDS.yearB,
    ]
  );

  await db.query(
    `
    insert into public.question_banks (id, school_id, subject_id, name, grade_level) values
      ($1, $3, $5, 'Bank Mat VIII', 8),
      ($2, $4, $6, 'Bank Fis XI', 11);
    `,
    [IDS.bankA, IDS.bankB, IDS.schoolA, IDS.schoolB, IDS.subjectA, IDS.subjectB]
  );

  await db.query(
    `
    insert into public.questions (id, school_id, question_bank_id, subject_id, prompt, difficulty) values
      ($1, $3, $5, $7, 'Hitung luas segitiga pada gambar!', 'Sedang'),
      ($2, $4, $6, $8, 'Hitung percepatan benda pada diagram!', 'Sedang');
    `,
    [
      IDS.questionA,
      IDS.questionB,
      IDS.schoolA,
      IDS.schoolB,
      IDS.bankA,
      IDS.bankB,
      IDS.subjectA,
      IDS.subjectB,
    ]
  );

  await db.query(
    `
    insert into public.question_options (id, question_id, label, content, position) values
      ($1, $5, 'A', '24 cm2', 1),
      ($2, $5, 'B', '48 cm2', 2),
      ($3, $6, 'A', '5 m/s2', 1),
      ($4, $6, 'B', '10 m/s2', 2);
    `,
    [IDS.optionA1, IDS.optionA2, IDS.optionB1, IDS.optionB2, IDS.questionA, IDS.questionB]
  );

  await db.query(
    `
    insert into public.question_answer_keys (question_id, correct_option_id) values
      ($1, $3),
      ($2, $4);
    `,
    [IDS.questionA, IDS.questionB, IDS.optionA1, IDS.optionB1]
  );

  await db.query(
    `
    insert into public.exams (id, school_id, academic_year_id, subject_id, title, grade_level, duration_minutes, status) values
      ($1, $3, $5, $7, 'Ujian Matematika VIII', 8, 60, 'open'),
      ($2, $4, $6, $8, 'Ujian Fisika XI', 11, 90, 'open');
    `,
    [
      IDS.examA,
      IDS.examB,
      IDS.schoolA,
      IDS.schoolB,
      IDS.yearA,
      IDS.yearB,
      IDS.subjectA,
      IDS.subjectB,
    ]
  );

  await db.query(
    `
    insert into public.exam_targets (school_id, exam_id, class_id) values
      ($1, $3, $5),
      ($2, $4, $6);
    `,
    [IDS.schoolA, IDS.schoolB, IDS.examA, IDS.examB, IDS.classA, IDS.classB]
  );

  await db.query(
    `
    insert into public.exam_questions (school_id, exam_id, question_id, position, points) values
      ($1, $3, $5, 1, 10),
      ($2, $4, $6, 1, 10);
    `,
    [IDS.schoolA, IDS.schoolB, IDS.examA, IDS.examB, IDS.questionA, IDS.questionB]
  );

  await db.query(
    `
    insert into public.exam_sessions (id, school_id, exam_id, room_name, status) values
      ($1, $3, $5, 'Lab Komputer 1', 'in_progress'),
      ($2, $4, $6, 'Lab Fisika B', 'open');
    `,
    [
      IDS.sessionA,
      IDS.sessionB,
      IDS.schoolA,
      IDS.schoolB,
      IDS.examA,
      IDS.examB,
    ]
  );

  // ---------------------------------------------------------------------------
  // TEST #3: Teacher can upload question images ONLY within authorized school scope
  // ---------------------------------------------------------------------------
  const pathA = `${IDS.schoolA}/${IDS.questionA}/segitiga.png`;
  const pathB = `${IDS.schoolB}/${IDS.questionB}/vektor.png`;

  await runAsAuthenticatedUser(db, IDS.schoolATeacher, async () => {
    // Teacher A uploads to School A storage & question_assets -> SUCCEEDS
    await db.query(
      `insert into storage.objects (bucket_id, name, owner) values ('question-assets', $1, $2);`,
      [pathA, IDS.schoolATeacher]
    );
    await db.query(
      `
      insert into public.question_assets
        (id, school_id, question_id, storage_path, mime_type, byte_size, width, height, sha256_checksum, alt_text, placement)
      values
        ($1, $2, $3, $4, 'image/png', 1024, 320, 240, $5, 'Segitiga siku-siku', 'below_prompt');
      `,
      [IDS.assetA, IDS.schoolA, IDS.questionA, pathA, VALID_SHA256]
    );
  });

  // Teacher A attempting to upload into School B storage or question_assets -> REJECTED by RLS
  await assert.rejects(
    runAsAuthenticatedUser(db, IDS.schoolATeacher, async () => {
      await db.query(
        `insert into storage.objects (bucket_id, name, owner) values ('question-assets', $1, $2);`,
        [pathB, IDS.schoolATeacher]
      );
    }),
    /row-level security/i,
    'Teacher A must NOT be able to upload question images into School B storage prefix'
  );

  await assert.rejects(
    runAsAuthenticatedUser(db, IDS.schoolATeacher, async () => {
      await db.query(
        `
        insert into public.question_assets
          (id, school_id, question_id, storage_path, mime_type, byte_size, sha256_checksum, alt_text, placement)
        values
          ($1, $2, $3, $4, 'image/png', 1024, $5, 'Cross tenant hijack', 'below_prompt');
        `,
        [IDS.assetB, IDS.schoolB, IDS.questionB, pathB, VALID_SHA256]
      );
    }),
    /row-level security/i,
    'Teacher A must NOT be able to insert question_assets for School B'
  );

  // Seed School B's legitimate image via Teacher B
  await runAsAuthenticatedUser(db, IDS.schoolBTeacher, async () => {
    await db.query(
      `insert into storage.objects (bucket_id, name, owner) values ('question-assets', $1, $2);`,
      [pathB, IDS.schoolBTeacher]
    );
    await db.query(
      `
      insert into public.question_assets
        (id, school_id, question_id, storage_path, mime_type, byte_size, width, height, sha256_checksum, alt_text, placement)
      values
        ($1, $2, $3, $4, 'image/png', 2048, 400, 300, $5, 'Diagram gaya', 'above_prompt');
      `,
      [IDS.assetB, IDS.schoolB, IDS.questionB, pathB, VALID_SHA256]
    );
  });

  // ---------------------------------------------------------------------------
  // TEST #2: Proctor CANNOT access answer keys, modify questions, view billing, or access School B
  // ---------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.schoolAProctor, async () => {
    const keysRes = await db.query(`select * from public.question_answer_keys;`);
    assert.equal(
      keysRes.rows.length,
      0,
      'Proctor MUST NEVER see any rows in public.question_answer_keys'
    );

    const subsRes = await db.query(`select * from public.school_subscriptions;`);
    assert.equal(
      subsRes.rows.length,
      0,
      'Proctor MUST NOT see school subscription billing records'
    );

    const sessionsRes = await db.query<{ id: string }>(`select id from public.exam_sessions;`);
    assert.deepEqual(
      sessionsRes.rows.map((r) => r.id),
      [IDS.sessionA],
      'Proctor A must only see School A sessions, never School B sessions'
    );

    // Proctor CAN manage attendance, rejoin authorization, announcements & audit logs for School A
    await db.query(
      `
      insert into public.exam_session_participants
        (school_id, exam_session_id, student_id, attendance_status, monitoring_status, rejoin_authorized)
      values
        ($1, $2, $3, 'present', 'in_progress', true);
      `,
      [IDS.schoolA, IDS.sessionA, IDS.studentRecordA]
    );

    await db.query(
      `
      insert into public.exam_session_announcements
        (school_id, exam_session_id, author_user_id, kind, severity, message)
      values
        ($1, $2, $3, 'announcement', 'info', 'Waktu tersisa 15 menit'),
        ($1, $2, $3, 'incident_escalation', 'critical', 'Router ruang Lab 1 restart');
      `,
      [IDS.schoolA, IDS.sessionA, IDS.schoolAProctor]
    );

    await db.query(
      `
      insert into public.audit_logs
        (actor_user_id, school_id, action, resource_type, resource_id)
      values
        ($1, $2, 'proctor.rejoin_authorized', 'student', $3);
      `,
      [IDS.schoolAProctor, IDS.schoolA, IDS.studentRecordA]
    );

    // Proctor attempting to update question text -> 0 rows affected due to RLS
    const updateQuestion = await db.query(
      `update public.questions set prompt = 'HACKED' where id = $1 returning id;`,
      [IDS.questionA]
    );
    assert.equal(updateQuestion.rows.length, 0, 'Proctor must not be able to edit questions');
  });

  // Proctor cannot upload question_assets either
  await assert.rejects(
    runAsAuthenticatedUser(db, IDS.schoolAProctor, async () => {
      await db.query(
        `
        insert into public.question_assets
          (school_id, question_id, storage_path, mime_type, byte_size, sha256_checksum, placement)
        values
          ($1, $2, $3, 'image/png', 512, $4, 'below_prompt');
        `,
        [IDS.schoolA, IDS.questionA, `${IDS.schoolA}/unauth.png`, VALID_SHA256]
      );
    }),
    /row-level security/i,
    'Proctor must NOT be allowed to upload question_assets'
  );

  // ---------------------------------------------------------------------------
  // TEST #13 (DB Layer): Offline packages forbid correctOptionId / correct_option_id
  // ---------------------------------------------------------------------------
  await assert.rejects(
    runAsAuthenticatedUser(db, IDS.schoolATeacher, async () => {
      await db.query(
        `
        insert into public.offline_exam_packages
          (id, school_id, exam_id, version, payload_sha256, student_safe_payload)
        values
          ($1, $2, $3, 1, $4, '{"questions":[{"id":"q1","correctOptionId":"A"}]}'::jsonb);
        `,
        [IDS.packageA, IDS.schoolA, IDS.examA, VALID_SHA256]
      );
    }),
    /offline_package_never_contains_answer_keys_check/,
    'PostgreSQL CHECK constraint must block any offline package containing correctOptionId'
  );

  // Valid student-safe offline package succeeds for School A & School B
  await runAsAuthenticatedUser(db, IDS.schoolATeacher, async () => {
    await db.query(
      `
      insert into public.offline_exam_packages
        (id, school_id, exam_id, version, payload_sha256, asset_count, student_safe_payload)
      values
        ($1, $2, $3, 1, $4, 1, '{"questions":[{"id":"q1","prompt":"Soal aman"}]}'::jsonb);
      `,
      [IDS.packageA, IDS.schoolA, IDS.examA, VALID_SHA256]
    );
  });

  await runAsAuthenticatedUser(db, IDS.schoolBTeacher, async () => {
    await db.query(
      `
      insert into public.offline_exam_packages
        (id, school_id, exam_id, version, payload_sha256, asset_count, student_safe_payload)
      values
        ($1, $2, $3, 1, $4, 1, '{"questions":[{"id":"qB","prompt":"Soal sekolah B"}]}'::jsonb);
      `,
      [IDS.packageB, IDS.schoolB, IDS.examB, VALID_SHA256]
    );
  });

  // ---------------------------------------------------------------------------
  // TEST #1: Student A CANNOT access School B data, answer keys, or internal escalations
  // ---------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.schoolAStudentUser, async () => {
    const answerKeys = await db.query(`select * from public.question_answer_keys;`);
    assert.equal(answerKeys.rows.length, 0, 'Student A must see 0 answer keys');

    const visibleAssets = await db.query<{ id: string; school_id: string }>(
      `select id, school_id from public.question_assets;`
    );
    assert.deepEqual(
      visibleAssets.rows.map((r) => r.id),
      [IDS.assetA],
      'Student A can read authorized Exam A asset, NEVER School B asset'
    );

    const visibleStorage = await db.query<{ name: string }>(
      `select name from storage.objects where bucket_id = 'question-assets';`
    );
    assert.deepEqual(
      visibleStorage.rows.map((r) => r.name),
      [pathA],
      'Student A storage.objects RLS must allow only School A authorized exam asset'
    );

    const visibleOfflinePkgs = await db.query<{ id: string }>(
      `select id from public.offline_exam_packages;`
    );
    assert.deepEqual(
      visibleOfflinePkgs.rows.map((r) => r.id),
      [IDS.packageA],
      'Student A must never read School B offline_exam_packages'
    );

    // Student A reads public session announcements, NOT internal `incident_escalation`!
    const visibleAnnouncements = await db.query<{ kind: string }>(
      `select kind from public.exam_session_announcements;`
    );
    assert.deepEqual(
      visibleAnnouncements.rows.map((r) => r.kind),
      ['announcement'],
      'Student A must not see internal proctor incident_escalation notes'
    );
  });

  await db.close();
});

test('TEST #4: Proctor & Teacher Asset Server Authorization Guards reject unauthorized roles and cross-school access', async () => {
  // 1. Runtime Proctor Guard
  assert.equal(verifyRuntimeProctorActor({}).status, 'unauthenticated');
  assert.equal(
    verifyRuntimeProctorActor({ actorRole: 'murid', actorId: 'stu-1' }).status,
    'unauthorized',
    'Students must be blocked from Proctor dashboard'
  );
  assert.equal(
    verifyRuntimeProctorActor({
      actorRole: 'guru',
      actorId: 'tch-02',
      actorUsername: 'budi_mat',
    }).status,
    'unauthorized',
    'Regular teachers without proctor role must be blocked from Proctor dashboard'
  );
  assert.equal(
    verifyRuntimeProctorActor({
      actorRole: 'proktor',
      actorId: 'prc-01',
      actorUsername: 'proktor',
      requestedSchoolId: DEFAULT_SCHOOL_B.id,
    }).status,
    'unauthorized',
    'Proctor from School A must be blocked from requesting School B sessions'
  );

  const validProctor = verifyRuntimeProctorActor({
    actorRole: 'proktor',
    actorId: 'prc-01',
    actorUsername: 'proktor',
    requestedSchoolId: DEFAULT_SCHOOL_A.id,
  });
  assert.equal(validProctor.status, 'authorized');
  if (validProctor.status === 'authorized') {
    assert.equal(validProctor.actor.role, 'proctor');
    assert.equal(validProctor.actor.schoolId, DEFAULT_SCHOOL_A.id);
  }

  // 2. Runtime Teacher Asset Guard (Blocks Students, Proctors, and Cross-School Teachers)
  assert.equal(
    verifyRuntimeTeacherAssetActor({ actorRole: 'murid' }).status,
    'unauthorized'
  );
  assert.equal(
    verifyRuntimeTeacherAssetActor({
      actorRole: 'proktor',
      actorUsername: 'proktor',
    }).status,
    'unauthorized',
    'Proctor must be blocked from uploading or deleting question images'
  );
  assert.equal(
    verifyRuntimeTeacherAssetActor({
      actorRole: 'guru',
      actorUsername: 'budi_mat',
      requestedSchoolId: DEFAULT_SCHOOL_B.id,
    }).status,
    'unauthorized',
    'Teacher A must be blocked from uploading question images to School B'
  );

  // 3. Supabase JWT + school_memberships Proctor Guard
  function buildMockSupabase(
    sub: string | null,
    memberships: Array<{ school_id: string; role: string; status: string }>
  ) {
    const client = {
      auth: {
        getClaims: async () =>
          sub
            ? { data: { claims: { sub, email: 'user@school.sch.id' } }, error: null }
            : { data: null, error: null },
      },
      from: (table: string) => ({
        select: () => ({
          eq: () => ({
            eq: async () => ({
              data: table === 'school_memberships' ? memberships : [],
              error: null,
            }),
            maybeSingle: async () => ({
              data: { full_name: 'Pengawas Resmi' },
              error: null,
            }),
          }),
        }),
      }),
    };
    return client as unknown as Parameters<typeof verifySupabaseProctorAccess>[0];
  }

  const unauthSupa = await verifySupabaseProctorAccess(buildMockSupabase(null, []));
  assert.equal(unauthSupa.status, 'unauthenticated');

  const teacherOnlySupa = await verifySupabaseProctorAccess(
    buildMockSupabase(IDS.schoolATeacher, [
      { school_id: IDS.schoolA, role: 'teacher', status: 'active' },
    ])
  );
  assert.equal(
    teacherOnlySupa.status,
    'unauthorized',
    'Supabase user with only teacher membership must be denied proctor access'
  );

  const crossSchoolSupa = await verifySupabaseProctorAccess(
    buildMockSupabase(IDS.schoolAProctor, [
      { school_id: IDS.schoolA, role: 'proctor', status: 'active' },
    ]),
    IDS.schoolB
  );
  assert.equal(
    crossSchoolSupa.status,
    'unauthorized',
    'Supabase proctor of School A must be denied access to School B'
  );

  const authorizedSupa = await verifySupabaseProctorAccess(
    buildMockSupabase(IDS.schoolAProctor, [
      { school_id: IDS.schoolA, role: 'proctor', status: 'active' },
    ]),
    IDS.schoolA
  );
  assert.equal(authorizedSupa.status, 'authorized');

  const proctorAssetDenied = await verifySupabaseTeacherAssetAccess(
    buildMockSupabase(IDS.schoolAProctor, [
      { school_id: IDS.schoolA, role: 'proctor', status: 'active' },
    ]),
    IDS.schoolA
  );
  assert.equal(proctorAssetDenied.status, 'unauthorized');
});
