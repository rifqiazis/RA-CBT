# Supabase Setup — RA-CBT SaaS Foundation, Offline PWA, Proctor & Question Assets

This guide prepares a staging or production Supabase project for RA-CBT School Assessment SaaS. Do not copy real student records into personal development projects.

## 1. Create a staging project

1. Create a Supabase project for RA-CBT staging.
2. Use a strong database password and store it in a password manager.
3. In **Project Settings → API**, copy the **Project URL** and **Publishable key**.
4. Add the environment variables to `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
NEXT_PUBLIC_MAX_QUESTION_IMAGE_BYTES=5242880
RA_CBT_OFFLINE_SIGNING_SECRET=GENERATE_A_32_BYTE_RANDOM_HEX_SECRET
```

5. **Never** put `service_role` or `sb_secret_*` into any `NEXT_PUBLIC_*` variable or browser bundle. `src/lib/supabase/env.ts` rejects secret keys at runtime if accidentally placed in `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## 2. Apply database migrations in order

Open **SQL Editor** in your Supabase project (or run `supabase db push`) and execute both migrations in chronological order:

1. `supabase/migrations/202612130001_initial_saas_core.sql`
   - Core multi-tenant SaaS tables (`schools`, `school_memberships`, `platform_admins`, `academic_years`, `classes`, `subjects`, `students`, `question_banks`, `questions`, `question_options`, isolated `question_answer_keys`, `exams`, `exam_sessions`, `exam_attempts`, `exam_answers`, `exam_violation_logs`, `subscription_plans`, `school_subscriptions`, `payments`, `audit_logs`), helper functions in `private.*`, and Row Level Security policies.
2. `supabase/migrations/202612140002_offline_pwa_proctor_and_assets.sql`
   - `public.question_assets` (multi-image attachments per prompt/option with SHA-256 checksums, preserving backward-compatible `questions.image_path`) + private `question-assets` Supabase Storage bucket and `storage.objects` RLS policies scoped to `<school_id>/...`.
   - `public.exam_session_participants` & `public.exam_session_announcements` (Proctor attendance, 8 monitoring statuses, heartbeat tracking, rejoin authorization, and announcements without exposing `question_answer_keys`).
   - `public.offline_exam_packages` (with PostgreSQL `CHECK` constraint forbidding `correctOptionId` / `correct_option_id`), `public.offline_attempt_leases` (HMAC-bound offline authorization leases), `public.offline_sync_events` (idempotent offline sync ledger), and append-only `audit_logs` insert policy for authenticated school staff.

Review migration output carefully. Never disable RLS to work around authorization checks.

## 3. Provision the first platform administrator

1. In **Authentication → Users**, create the operator account using a dedicated RA-CBT email address.
2. Verify the account and copy its Auth user UUID.
3. In **SQL Editor**, insert the UUID into `public.platform_admins`:

```sql
insert into public.platform_admins (user_id)
values ('PASTE_AUTH_USER_UUID_HERE');
```

4. Sign in at `/platform/login`. Server-side guards (`src/proxy.ts` and `src/lib/platform/auth.ts`) verify the JWT via `supabase.auth.getClaims()` and check active membership in `public.platform_admins`.

## 4. Provision school staff & proctors

Assign school roles in `public.school_memberships` (`role` in `'school_admin'`, `'teacher'`, `'proctor'`):

- **`school_admin`**: Manages school settings, academic years, classes, teachers, proctors, students, and can access `/school`, `/teacher`, and `/proctor` for their `school_id`.
- **`teacher`**: Manages question banks, `question_assets` uploads in `question-assets/<school_id>/...`, exam packages, and student reports within their `school_id`.
- **`proctor`**: Accesses `/proctor`, `/proctor/sessions`, and `/proctor/sessions/[sessionId]` for their `school_id`; manages session state, attendance, announcements, rejoin authorization, and escalations; **cannot** read `public.question_answer_keys`, edit questions/answers/grades, or view subscription billing.

## 5. Environment Variables Reference

| Variable | Scope | Required For | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + Server | `/platform`, Supabase Auth, Storage & Realtime | Supabase Project URL (`https://<project-ref>.supabase.co`). |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser + Server | `/platform`, Supabase Auth, Storage & Realtime | Public publishable key (`sb_publishable_...`). **Never** put `service_role` or `sb_secret_...` here. |
| `RA_CBT_OFFLINE_SIGNING_SECRET` | **Server-only** | Offline exam HMAC leases & signed asset URLs | 32+ byte secret used by `src/lib/offline/leaseServer.ts` and `src/lib/assets/storage.ts`. Falls back to a local dev-only key when `NODE_ENV !== 'production'`. |
| `NEXT_PUBLIC_MAX_QUESTION_IMAGE_BYTES` | Browser + Server | Question Editor image uploader | Max image size in bytes (default `5242880` = 5 MB; hard server cap 10 MB). |
| `NEXT_PUBLIC_APP_NAME` | Browser + Server | App UI & PWA metadata | Optional display name (default `"RA-CBT"`). |
| `NEXT_PUBLIC_DEFAULT_KKM` | Browser + Server | CBT passing score default | Optional default passing score threshold (default `75`). |
| `GOOGLE_SHEETS_WEBHOOK_URL` | Server | Legacy Sheets export | Optional webhook URL for legacy Google Sheets export. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Server | Legacy Sheets export | Optional Google Service Account email. |
| `GOOGLE_PRIVATE_KEY` | Server | Legacy Sheets export | Optional Google Service Account private key (server-only). |
| `GOOGLE_SPREADSHEET_ID` | Server | Legacy Sheets export | Optional target spreadsheet ID. |

## 6. Security & Offline Architecture Notes

- **Zero Answer-Key Leakage**: Offline exam packages (`/api/offline/package/[examId]` and `public.offline_exam_packages`) strip `correctOptionId` and `explanation` on the server. Final grading always executes server-side (`/api/offline/sync` and `/api/submit`).
- **Offline Browser Honesty**: The Offline Exam PWA follows *"Download while online → Conduct exam offline → Auto-sync on reconnection"*. Disconnected client browsers cannot stream live telemetry to proctors until network connectivity returns; the Proctor Console marks disconnected devices with stale-heartbeat indicators rather than fabricating live states. For 100% air-gapped school labs without initial internet access, deploy an on-premise school LAN server node.
