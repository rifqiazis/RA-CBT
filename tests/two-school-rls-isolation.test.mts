import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const IDS = {
  platformAdmin: '10000000-0000-4000-8000-000000000001',
  schoolAAdmin: '20000000-0000-4000-8000-000000000001',
  schoolATeacher: '20000000-0000-4000-8000-000000000002',
  schoolAStudentUser: '20000000-0000-4000-8000-000000000003',
  schoolBAdmin: '30000000-0000-4000-8000-000000000001',
  schoolBTeacher: '30000000-0000-4000-8000-000000000002',
  schoolBStudentUser: '30000000-0000-4000-8000-000000000003',
  outsiderUser: '90000000-0000-4000-8000-000000000099',

  schoolA: 'aaaa0000-0000-4000-8000-000000000001',
  schoolB: 'bbbb0000-0000-4000-8000-000000000002',

  planStarter: '40000000-0000-4000-8000-000000000001',
  yearA: 'aaaa0000-0000-4000-8000-000000000010',
  yearB: 'bbbb0000-0000-4000-8000-000000000010',
  classA: 'aaaa0000-0000-4000-8000-000000000020',
  classB: 'bbbb0000-0000-4000-8000-000000000020',
  subjectA: 'aaaa0000-0000-4000-8000-000000000030',
  subjectB: 'bbbb0000-0000-4000-8000-000000000030',
  studentRecordA: 'aaaa0000-0000-4000-8000-000000000040',
  studentRecordB: 'bbbb0000-0000-4000-8000-000000000040',
  bankA: 'aaaa0000-0000-4000-8000-000000000050',
  bankB: 'bbbb0000-0000-4000-8000-000000000050',
  questionA: 'aaaa0000-0000-4000-8000-000000000060',
  questionB: 'bbbb0000-0000-4000-8000-000000000060',
  optionA1: 'aaaa0000-0000-4000-8000-000000000061',
  optionA2: 'aaaa0000-0000-4000-8000-000000000062',
  optionB1: 'bbbb0000-0000-4000-8000-000000000061',
  optionB2: 'bbbb0000-0000-4000-8000-000000000062',
  examA: 'aaaa0000-0000-4000-8000-000000000070',
  examB: 'bbbb0000-0000-4000-8000-000000000070',
  sessionA: 'aaaa0000-0000-4000-8000-000000000080',
  subA: 'aaaa0000-0000-4000-8000-000000000090',
  subB: 'bbbb0000-0000-4000-8000-000000000090',
};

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

test('PostgreSQL migration + RLS two-school tenant isolation and platform_admins authorization', async () => {
  const db = new PGlite({ extensions: { pgcrypto } });

  // 1. Bootstrap minimal Supabase-compatible auth schema and roles (NOBYPASSRLS)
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

    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);

  // 2. Apply actual initial SaaS core SQL migration verbatim
  const migrationPath = path.resolve(
    import.meta.dirname,
    '../supabase/migrations/202612130001_initial_saas_core.sql'
  );
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  await db.exec(migrationSql);

  // Grant standard Supabase table privileges to `authenticated` so RLS policies govern access
  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant usage, select on all sequences in schema public to authenticated;
  `);

  // 3. Verify RLS is enabled on all 25 application tables in schema public
  const rlsCheck = await db.query<{ tablename: string; rowsecurity: boolean }>(`
    select tablename, rowsecurity
    from pg_tables
    where schemaname = 'public'
    order by tablename;
  `);
  assert.equal(rlsCheck.rows.length, 25, 'Expected 25 public tables from migration');
  for (const tbl of rlsCheck.rows) {
    assert.equal(
      tbl.rowsecurity,
      true,
      `RLS must be enabled on public.${tbl.tablename}`
    );
  }

  // 4. Provision Auth users (verifying profile auto-provisioning trigger)
  await db.query(
    `
    insert into auth.users (id, email, raw_user_meta_data) values
      ($1, 'superadmin@racbt.id', '{"full_name":"Platform Super Admin"}'::jsonb),
      ($2, 'admin@smpn1bdg.sch.id', '{"full_name":"Admin SMPN 1"}'::jsonb),
      ($3, 'guru@smpn1bdg.sch.id', '{"full_name":"Guru SMPN 1"}'::jsonb),
      ($4, 'siswa@smpn1bdg.sch.id', '{"full_name":"Siswa SMPN 1"}'::jsonb),
      ($5, 'admin@sman2sby.sch.id', '{"full_name":"Admin SMAN 2"}'::jsonb),
      ($6, 'guru@sman2sby.sch.id', '{"full_name":"Guru SMAN 2"}'::jsonb),
      ($7, 'siswa@sman2sby.sch.id', '{"full_name":"Siswa SMAN 2"}'::jsonb),
      ($8, 'outsider@example.com', '{"full_name":"Outsider User"}'::jsonb);
    `,
    [
      IDS.platformAdmin,
      IDS.schoolAAdmin,
      IDS.schoolATeacher,
      IDS.schoolAStudentUser,
      IDS.schoolBAdmin,
      IDS.schoolBTeacher,
      IDS.schoolBStudentUser,
      IDS.outsiderUser,
    ]
  );

  const profileCount = await db.query<{ count: string }>(
    `select count(*)::text as count from public.profiles;`
  );
  assert.equal(
    Number(profileCount.rows[0].count),
    8,
    'on_auth_user_created_profile trigger must create 1 profile per auth.users row'
  );

  // 5. Seed Platform Admin + Two Isolated Tenant Schools (School A & School B)
  await db.query(`insert into public.platform_admins (user_id) values ($1);`, [
    IDS.platformAdmin,
  ]);

  await db.query(
    `
    insert into public.plans (id, code, name, price_idr, billing_period, max_students, max_teachers)
    values ($1, 'PRO_YEARLY', 'Pro Yearly', 6000000, 'yearly', 1000, 75);
    `,
    [IDS.planStarter]
  );

  await db.query(
    `
    insert into public.schools (id, name, npsn, school_code, education_levels, city, status)
    values
      ($1, 'SMP Negeri 1 Bandung', '20219001', 'SMPN1-BDG', array['SMP'], 'Bandung', 'active'),
      ($2, 'SMA Negeri 2 Surabaya', '20532002', 'SMAN2-SBY', array['SMA'], 'Surabaya', 'trial');
    `,
    [IDS.schoolA, IDS.schoolB]
  );

  await db.query(
    `
    insert into public.school_memberships (school_id, user_id, role, status) values
      ($1, $3, 'school_admin', 'active'),
      ($1, $4, 'teacher', 'active'),
      ($2, $5, 'school_admin', 'active'),
      ($2, $6, 'teacher', 'active');
    `,
    [IDS.schoolA, IDS.schoolB, IDS.schoolAAdmin, IDS.schoolATeacher, IDS.schoolBAdmin, IDS.schoolBTeacher]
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
      ($1, $3, $5, 'VII-A', 7),
      ($2, $4, $6, 'X-1', 10);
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
      ($1, $3, $5, '0081000001', 'Budi Santoso (School A)', 'active'),
      ($2, $4, $6, '0062000002', 'Siti Rahma (School B)', 'active');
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
      ($1, $3, $5, 'Bank Matematika VII', 7),
      ($2, $4, $6, 'Bank Fisika X', 10);
    `,
    [IDS.bankA, IDS.bankB, IDS.schoolA, IDS.schoolB, IDS.subjectA, IDS.subjectB]
  );

  await db.query(
    `
    insert into public.questions (id, school_id, question_bank_id, subject_id, prompt, difficulty) values
      ($1, $3, $5, $7, 'Berapakah 7 x 8?', 'Mudah'),
      ($2, $4, $6, $8, 'Satuan SI untuk gaya adalah?', 'Mudah');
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
      ($1, $5, 'A', '56', 1),
      ($2, $5, 'B', '54', 2),
      ($3, $6, 'A', 'Newton', 1),
      ($4, $6, 'B', 'Joule', 2);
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
      ($1, $3, $5, $7, 'UTS Matematika Kelas 7', 7, 60, 'open'),
      ($2, $4, $6, $8, 'UTS Fisika Kelas 10', 10, 90, 'open');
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
    insert into public.exam_sessions (id, school_id, exam_id, status)
    values ($1, $2, $3, 'open');
    `,
    [IDS.sessionA, IDS.schoolA, IDS.examA]
  );

  await db.query(
    `
    insert into public.school_subscriptions (id, school_id, plan_id, status) values
      ($1, $3, $5, 'active'),
      ($2, $4, $5, 'trial');
    `,
    [IDS.subA, IDS.subB, IDS.schoolA, IDS.schoolB, IDS.planStarter]
  );

  await db.query(
    `
    insert into public.payments (school_id, subscription_id, provider, amount_idr, status) values
      ($1, $3, 'manual_transfer', 6000000, 'pending'),
      ($2, $4, 'manual_transfer', 6000000, 'paid');
    `,
    [IDS.schoolA, IDS.schoolB, IDS.subA, IDS.subB]
  );

  await db.query(
    `
    insert into public.audit_logs (school_id, actor_user_id, action, resource_type, resource_id) values
      ($1, $3, 'school.activated', 'school', 'SMPN1-BDG'),
      ($2, $3, 'school.trial_started', 'school', 'SMAN2-SBY');
    `,
    [IDS.schoolA, IDS.schoolB, IDS.platformAdmin]
  );

  // -------------------------------------------------------------------------
  // TEST A: Authorized Platform Super Admin sees both schools & global metrics
  // -------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.platformAdmin, async () => {
    const adminCheck = await db.query(
      `select user_id from public.platform_admins where user_id = $1;`,
      [IDS.platformAdmin]
    );
    assert.equal(adminCheck.rows.length, 1);

    const schools = await db.query(`select id from public.schools;`);
    assert.equal(schools.rows.length, 2, 'Platform admin must see both School A and School B');

    const subs = await db.query(`select id from public.school_subscriptions;`);
    assert.equal(subs.rows.length, 2);

    const payments = await db.query(`select id from public.payments;`);
    assert.equal(payments.rows.length, 2);

    const audits = await db.query(`select id from public.audit_logs;`);
    assert.equal(audits.rows.length, 2);
  });

  // -------------------------------------------------------------------------
  // TEST B: School A Admin is strictly isolated from School B and platform_admins
  // -------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.schoolAAdmin, async () => {
    const platformAdminRows = await db.query(`select user_id from public.platform_admins;`);
    assert.equal(
      platformAdminRows.rows.length,
      0,
      'School A Admin must NOT see platform_admins'
    );

    const visibleSchools = await db.query<{ id: string }>(`select id from public.schools;`);
    assert.deepEqual(
      visibleSchools.rows.map((r) => r.id),
      [IDS.schoolA],
      'School A Admin must ONLY see School A'
    );

    const visibleStudents = await db.query<{ school_id: string }>(
      `select school_id from public.students;`
    );
    assert.deepEqual(visibleStudents.rows.map((r) => r.school_id), [IDS.schoolA]);

    const visibleSubs = await db.query<{ school_id: string }>(
      `select school_id from public.school_subscriptions;`
    );
    assert.deepEqual(visibleSubs.rows.map((r) => r.school_id), [IDS.schoolA]);

    const visiblePayments = await db.query<{ school_id: string }>(
      `select school_id from public.payments;`
    );
    assert.deepEqual(visiblePayments.rows.map((r) => r.school_id), [IDS.schoolA]);

    const visibleAudits = await db.query<{ school_id: string }>(
      `select school_id from public.audit_logs;`
    );
    assert.deepEqual(visibleAudits.rows.map((r) => r.school_id), [IDS.schoolA]);

    // Attempting to update School B must affect 0 rows due to RLS
    const crossUpdate = await db.query(
      `update public.schools set name = 'Hacked Name' where id = $1 returning id;`,
      [IDS.schoolB]
    );
    assert.equal(crossUpdate.rows.length, 0, 'School A Admin cannot update School B');

    // Attempting to insert a student into School B must be rejected by RLS WITH CHECK
    await assert.rejects(
      () =>
        db.query(
          `insert into public.students (school_id, nisn, full_name) values ($1, '999999', 'Injected');`,
          [IDS.schoolB]
        ),
      /row-level security/i
    );
  });

  // -------------------------------------------------------------------------
  // TEST C: School B Teacher is isolated from School A AND cannot read billing
  // -------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.schoolBTeacher, async () => {
    const visibleQuestions = await db.query<{ id: string }>(
      `select id from public.questions;`
    );
    assert.deepEqual(visibleQuestions.rows.map((r) => r.id), [IDS.questionB]);

    const visibleKeys = await db.query<{ question_id: string }>(
      `select question_id from public.question_answer_keys;`
    );
    assert.deepEqual(
      visibleKeys.rows.map((r) => r.question_id),
      [IDS.questionB],
      'School B Teacher can read School B answer keys but NEVER School A answer keys'
    );

    const visibleSubs = await db.query(`select id from public.school_subscriptions;`);
    assert.equal(visibleSubs.rows.length, 0, 'Teachers must not access school billing/subscriptions');

    const visiblePayments = await db.query(`select id from public.payments;`);
    assert.equal(visiblePayments.rows.length, 0, 'Teachers must not access payment records');

    // Cross-tenant question insert into School A must fail RLS
    await assert.rejects(
      () =>
        db.query(
          `insert into public.questions (school_id, prompt) values ($1, 'Cross-tenant question');`,
          [IDS.schoolA]
        ),
      /row-level security/i
    );
  });

  // -------------------------------------------------------------------------
  // TEST D: Student cannot access platform_admins, School B, other students,
  //         question_answer_keys, or direct attempt writes
  // -------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.schoolAStudentUser, async () => {
    const platformAdmins = await db.query(`select user_id from public.platform_admins;`);
    assert.equal(platformAdmins.rows.length, 0);

    const visibleSchools = await db.query<{ id: string }>(`select id from public.schools;`);
    assert.deepEqual(visibleSchools.rows.map((r) => r.id), [IDS.schoolA]);

    const visibleStudents = await db.query<{ id: string }>(`select id from public.students;`);
    assert.deepEqual(
      visibleStudents.rows.map((r) => r.id),
      [IDS.studentRecordA],
      'Student must see only their own student record'
    );

    const visibleExams = await db.query<{ id: string }>(`select id from public.exams;`);
    assert.deepEqual(
      visibleExams.rows.map((r) => r.id),
      [IDS.examA],
      'Student sees their targeted School A exam and NEVER School B exams'
    );

    const visibleOptions = await db.query<{ question_id: string }>(
      `select distinct question_id from public.question_options;`
    );
    assert.deepEqual(visibleOptions.rows.map((r) => r.question_id), [IDS.questionA]);

    const leakedAnswerKeys = await db.query(
      `select question_id, correct_option_id from public.question_answer_keys;`
    );
    assert.equal(
      leakedAnswerKeys.rows.length,
      0,
      'CRITICAL: Students must NEVER be able to read question_answer_keys'
    );

    // Direct INSERT into exam_attempts by a student client must be denied by RLS
    await assert.rejects(
      () =>
        db.query(
          `insert into public.exam_attempts (school_id, exam_session_id, exam_id, student_id)
           values ($1, $2, $3, $4);`,
          [IDS.schoolA, IDS.sessionA, IDS.examA, IDS.studentRecordA]
        ),
      /row-level security/i
    );
  });

  // -------------------------------------------------------------------------
  // TEST E: Unauthorized outsider sees zero tenant rows and cannot self-escalate
  // -------------------------------------------------------------------------
  await runAsAuthenticatedUser(db, IDS.outsiderUser, async () => {
    for (const tableName of [
      'platform_admins',
      'schools',
      'students',
      'questions',
      'question_answer_keys',
      'exams',
      'school_subscriptions',
      'payments',
      'audit_logs',
    ]) {
      const res = await db.query(`select count(*)::int as cnt from public.${tableName};`);
      assert.equal(
        (res.rows[0] as { cnt: number }).cnt,
        0,
        `Outsider user must see 0 rows in public.${tableName}`
      );
    }

    // Outsider cannot add themselves to platform_admins
    await assert.rejects(
      () =>
        db.query(`insert into public.platform_admins (user_id) values ($1);`, [
          IDS.outsiderUser,
        ]),
      /row-level security/i
    );
  });

  // -------------------------------------------------------------------------
  // TEST F: Composite foreign keys block cross-tenant linking even for superuser/admin
  // -------------------------------------------------------------------------
  await assert.rejects(
    () =>
      db.query(
        `insert into public.exam_targets (school_id, exam_id, class_id) values ($1, $2, $3);`,
        [IDS.schoolA, IDS.examA, IDS.classB]
      ),
    /foreign key constraint/i
  );

  await assert.rejects(
    () =>
      db.query(
        `insert into public.exam_questions (school_id, exam_id, question_id, position) values ($1, $2, $3, 2);`,
        [IDS.schoolA, IDS.examA, IDS.questionB]
      ),
    /foreign key constraint/i
  );

  await db.close();
});
