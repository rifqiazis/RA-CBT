# RA-CBT SaaS Migration Plan

## Guiding rule

Keep the current product UI and assessment calculations where they are sound. Replace the persistence and trust boundaries incrementally. Do not attempt a one-shot rewrite and do not point the current app at production student data.

## Current code areas and migration actions

| Existing path | Current concern | Target |
|---|---|---|
| src/lib/store.ts | Demo students, teachers, exam, submissions hardcoded | Keep only isolated fixtures under tests/demo; never seed production accounts |
| src/lib/auth.ts | localStorage sessions, generated tokens, permissive fallback passwords, plaintext demo PIN | Supabase Auth + server-validated session + profile/membership |
| src/lib/cloudDb.ts | JSON whole-database sync, Google Apps Script proxy, URL supplied by browser | Retire as primary persistence; use typed Supabase services |
| src/app/api/sync/cloud/route.ts | SSRF / arbitrary target URL risk, client-controlled webhook | Remove or restrict to allowlisted integrations; server-managed secrets only |
| src/app/api/submit/route.ts | in-memory submissions, accepts client-computed submission | Authenticated attempt service; server scoring |
| src/app/api/exams/route.ts | in-memory exam and answer-bearing payload | Server-authorized exam service; student-safe DTO |
| src/app/api/analytics/route.ts | accepts arbitrary exam/submissions from request | Read authorized stored attempts; compute server-side |
| src/app/api/recalculate/route.ts | trusts arbitrary body and demo defaults | Admin/teacher authorization + audit; versioned recalculation |
| src/app/exam/[id]/page.tsx | localStorage student session/answers, key-bearing question data risk | Authenticated attempt, safe question DTO, server autosave |
| src/app/student/page.tsx | local client state and local roster/cache | Authenticated student profile and assigned sessions |
| src/app/teacher/page.tsx | localStorage whole-system state, browser pushes global cloud payload | Tenant-scoped school data services |
| src/app/teacher/students/page.tsx | local roster management | Tenant-scoped import and roster CRUD |
| src/app/teacher/teachers/page.tsx | local roster and role checks | Supabase school memberships and invitations |
| src/components/CloudSyncModal.tsx | global database backup/sync UX | Admin-only export/backup interface after server storage exists |
| src/components/GoogleSheetsSyncModal.tsx | direct webhook integration | Optional per-school integration via secured server endpoint |

## Migration sequence

### M0 — Non-destructive baseline
- Create a new feature branch.
- Add Supabase migration files and architecture records.
- Do not change the existing main branch or production behavior.
- Create separate local/staging/production Supabase projects.

### M1 — Platform dashboard foundation
- Add @supabase/ssr and @supabase/supabase-js.
- Create browser/server client factories.
- Add middleware/proxy session refresh following the current Next.js version's Supabase SSR guide.
- Add server-only guard for platform-admin role.
- Provision the first platform-admin account out-of-band.
- Build /platform overview and /platform/schools.
- Use real query results; use clear empty state when staging has no tenant records.
- Add tests for unauthorized role access.

### M2 — Tenant onboarding and billing records
- Build school create/edit/activate/suspend services.
- Build plans/subscriptions/payment tables and read views.
- Do not integrate payment gateway until manual subscription flow and audit trail work.
- Add idempotent webhook processing in a later billing phase.

### M3 — School admin and identity
- Migrate profile and membership before student roster.
- Create school admin invitation flow.
- Create teacher invitation flow.
- Choose student Auth UX. Recommended: individual Auth user + activation link. If NISN/PIN login remains necessary, implement a server-only broker and hashed credential storage, rate limits and lockouts.
- Do not retain student NISN/PIN login based on client roster download.

### M4 — School academic setup
- Migrate classes, academic years, subjects and students.
- Build CSV import with preview, validation, duplicate report and rollback.
- Attach each imported record to the current school derived from verified membership.

### M5 — Assessment authoring and exam delivery
- Migrate question banks, questions, options and answer keys.
- Move answer keys out of the student-readable question response.
- Build server-side exam publication and candidate DTO.
- Store per-attempt order server-side.
- Add session lifecycle and proctor workflow.

### M6 — Attempt, grading and reports
- Start attempt through authenticated service.
- Autosave answer with idempotency and ownership verification.
- Validate deadline and submission status on server.
- Grade against server-side answer key only.
- Migrate analytics and Rapor Pintar against persisted attempts.

### M7 — Cutover
- Run old and new systems in parallel only with anonymized test data.
- Validate record counts and score parity.
- Freeze edits during final migration.
- Export, checksum, import, compare, and sign off.
- Keep rollback plan and archive old data according to school agreement and privacy policy.

## Vibe-coding delivery protocol

For each work item:
1. Ask the agent to inspect exact files and propose a minimal plan.
2. Define allowed file paths and explicit non-goals.
3. Ask for tests before or alongside implementation.
4. Work on a feature branch.
5. Run typecheck, lint, build, unit tests and RLS/security tests.
6. Review diff for accidental secrets, data leakage and unrelated changes.
7. Deploy to staging and manually test all roles.
8. Merge only when acceptance criteria pass.

Never ask an agent to "convert the whole repository to SaaS" in one prompt.

## Current first task

Implement only:
- Supabase SSR client scaffolding.
- Platform-admin server authorization helper.
- /platform shell and overview.
- /platform/schools list shell.
- Empty/loading/error states.
- Tests for route protection and aggregate metric query.
Do not migrate current teacher/student pages in this task.
