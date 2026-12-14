# RA-CBT School — SaaS Architecture (Decision Record)

Status: Proposed implementation architecture  
Repository baseline: Next.js 16, React 18, TypeScript, Tailwind CSS  
Business model: one shared SaaS platform, tenant-isolated school data  
Initial market: SMP and SMA/SMK

## 1. Product boundary

RA-CBT is a school assessment platform, not merely an exam screen. The product includes:
- Platform operations: school onboarding, plans, subscriptions, payments, service health and audit.
- School operations: academic years, classes, subjects, staff, student rosters and school settings.
- Assessment lifecycle: question banks, exams, exam targets, proctor sessions, attempts, grading and reports.
- Learning evaluation: item difficulty, discrimination, distractor analysis and student topic reports.

SMP and SMA/SMK share one schema. grade_level represents 7–12; schools.education_levels identifies SMP, SMA and/or SMK. Do not create separate applications or databases by education level.

## 2. Runtime architecture

Browser
  -> Next.js App Router UI
  -> server-only application services / route handlers / server actions
  -> Supabase Auth (identity)
  -> Supabase PostgreSQL (tenant-scoped source of truth, RLS)
  -> Supabase Storage (school logos, question images, report exports)
  -> payment provider webhook (later phase)

Deployment:
- Vercel for Next.js.
- Supabase managed PostgreSQL/Auth/Storage.
- One custom domain initially; optional school subdomain routing later.
- Local, preview/staging and production environments must use separate Supabase projects.
- Secrets only in server environment variables. Never expose service role keys to NEXT_PUBLIC_*.

## 3. Multi-tenancy and identity

Tenant boundary is schools.id (school_id on every tenant-owned row).

Identity:
- auth.users is the canonical login identity.
- profiles contains shared user-facing profile data.
- school_memberships assigns school_admin, teacher, or proctor to a school.
- students.auth_user_id maps a student record to an Auth identity.
- platform_admins is a protected allowlist for RA-CBT operators.
- One user may have memberships in more than one school; active school context must be explicit.

School code is a lookup/routing hint, never an authorization credential.

Student login:
- Preferred MVP: issue Supabase Auth identities for students and use a one-time activation / password reset process.
- If school wants NISN + PIN UX, implement a server-only login broker that maps school code + NISN + PIN to Auth. Store only salted password hashes in a dedicated credential store; rate-limit, lock out repeated failures, rotate temporary PINs, and never query the roster from the browser. Never use NISN as an Auth password or return whether a given NISN exists.
- Do not retain current plaintext student PIN/password fields.

## 4. Authorization

- Enable RLS on all exposed application tables.
- All reads and writes are constrained by platform-admin, school membership, student ownership or explicit exam participation.
- Platform-admin accounts are provisioned out-of-band (SQL/controlled operator process), not self-registered from public UI.
- School admins manage school records and memberships only within their school.
- Teachers manage question banks and exams within their school.
- Proctors manage sessions, not answer keys or school billing.
- Students can read only the published exam payload and their own attempts/results.
- Answer keys remain in a separate table / server-only schema; never include correct options in student payloads.
- Attempts, answers, grading and final submission use audited server-side RPC/service functions. No broad direct client insert/update policy for answer tables.
- Payment status and subscription changes are driven by verified server-side payment webhooks, not browser claims.
- Use append-only audit events for sensitive actions.

The first SQL migration is a conservative foundation, not complete production authorization. Review every policy using two-school adversarial tests before opening the platform to users. In particular, do not use service role in route handlers without deriving school context from verified server-side identity and enforcing permission checks in the application service.

## 5. Data model domains

Identity / tenancy:
profiles, platform_admins, schools, school_memberships

Academic setup:
academic_years, classes, subjects, students, student_class_enrollments

Assessment content:
question_banks, questions, question_options, question_answer_keys

Exam operations:
exams, exam_targets, exam_questions, exam_sessions, exam_attempts, exam_answers, exam_violation_logs

Evaluation:
exam_item_analyses

SaaS commerce and governance:
plans, school_subscriptions, payments, audit_logs

## 6. Dashboard information architecture

Platform Super Admin:
- Overview: school counts, active/trial/suspended schools, active subscriptions, MRR/ARR (only after billing model is finalized), recent activity.
- Schools: search, filter, detail, create, activate/suspend; show school profile, membership, student count, subscription and activity.
- Subscriptions: plan, period, status and expiry; manual overrides must be audited.
- Plans: limits and entitlements.
- Payments: provider reference, amount, status and webhook trace.
- Audit & operations: privileged actions, failed integrations, service announcements.

School Admin:
- School profile and academic year.
- Classes, teachers and students.
- Subscription and usage.
- No cross-tenant school listing.

Teacher:
- Question banks, exam authoring, classes and results.

Proctor:
- Active sessions, attendance, incident monitoring and controlled session actions.

## 7. API/service boundaries

Use server-only service modules, not direct browser calls for privileged functions:
- platform/schools: onboard/update/suspend school.
- platform/subscriptions: plan assignment and subscription status.
- platform/dashboard: aggregate platform metrics.
- school/roster: class/student/teacher imports and CRUD.
- assessment/question-bank: authoring and import.
- assessment/exams: schedule, publish and target exam.
- assessment/sessions: open/pause/close.
- assessment/attempts: start, save answer, submit, server grading.
- analytics/item-analysis: calculate after sufficient submissions.
- billing/webhooks: validate provider signature and idempotently process events.

Every service must accept a verified actor context and enforce role + tenant scope. Avoid accepting a client-supplied school_id as proof of authorization.

## 8. Exam integrity and resilience

- Generate a stable per-attempt question/option order server-side; store the order on the attempt.
- Student exam payload excludes answer keys and explanations until policy allows release.
- Autosave answers via authenticated endpoint/RPC with attempt ownership checks and idempotency.
- Server is authoritative for start time, duration, cutoff and final score.
- Use a unique (attempt_id, question_id) constraint and idempotency keys for retries.
- Keep client local cache for recovery only; never treat it as authoritative.
- Define reconnect policy and proctor override workflow.
- Fullscreen/tab detection is a deterrent and audit signal, not a guarantee against cheating.

## 9. Storage and operations

- Supabase Storage buckets for private school assets.
- Signed URLs for private exports/images.
- Automated database backups and tested restore procedure.
- Structured logs with request ID, actor ID, school ID and action.
- Rate limits on login, student PIN broker, exam start, answer save and exports.
- Load test representative cohorts (e.g., 300, 600, 1,000 concurrent candidates) before promising capacity.
- Keep private student/assessment data out of analytics trackers.

## 10. Phased implementation

1. Platform foundation: this schema, Supabase SSR setup, platform-admin provisioning, dashboard read models.
2. Platform operations: schools, plans, subscriptions, audit.
3. School administration: membership, roster, academic setup.
4. Assessment migration: question banks, exams, sessions and student-safe payload.
5. Attempt lifecycle: server autosave, submission, grading and results.
6. Analytics and reports: item analysis and Rapor Pintar.
7. Billing: provider checkout, signed webhook, reconciliation and entitlements.
8. Hardening: privacy/legal documents, RLS adversarial tests, load and recovery tests, monitoring and backup drills.

## 11. Definition of done for the first dashboard milestone

- Super Admin route is restricted to platform_admins.
- Dashboard queries aggregate counts on the server and never exposes service role credentials.
- School rows are paginated and searchable.
- Loading, empty, error and unauthorized states are implemented.
- No mock production counts are shown as real values.
- A teacher, student or school admin cannot access platform administration.
- RLS and route guard tests cover two separate schools.
