# Supabase Setup — RA-CBT SaaS Foundation

This guide prepares a staging Supabase project for the first dashboard milestone. Do not use real student records yet.

## 1. Create a staging project

1. Create a Supabase project for RA-CBT staging.
2. Use a strong database password and store it in a password manager.
3. In Project Settings → API, copy the Project URL and Publishable key.
4. Add the following to the local .env.local file when the Supabase SDK integration is added:

    NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY

5. Never put the service_role / secret key into a NEXT_PUBLIC_ variable or browser code.

## 2. Apply the initial schema

Open SQL Editor in the staging project and run:

    supabase/migrations/202612130001_initial_saas_core.sql

The migration creates identity and platform administrator tables; schools and memberships; academic years, classes, subjects, students and enrollments; question banks, questions, options and separate answer keys; exams, targets, sessions, attempts, answers and violation logs; item analysis, plans, subscriptions, payments and audit logs; RLS policies and authorization helper functions.

Review migration output. If it fails, stop and fix the migration before continuing. Do not disable RLS to make the dashboard appear to work.

## 3. Provision the first platform administrator

1. In Authentication → Users, create the operator account using a dedicated RA-CBT email address.
2. Verify the account and copy its Auth user UUID.
3. In SQL Editor, run the following with the real UUID:

    insert into public.platform_admins (user_id)
    values ('PASTE_AUTH_USER_UUID_HERE');

4. Sign in with that account only after the application has a Supabase SSR sign-in flow and a server-side platform-admin guard.

Do not expose a public make-me-an-administrator action. Platform admin provisioning is an operator-only task.

## 4. Important limitations of this first migration

- It establishes the schema and a conservative first RLS boundary; it is not a production-ready exam workflow.
- The current RA-CBT frontend has not yet been migrated to Supabase.
- Student attempts and answer writes have no direct table write policies by design. The next assessment phase must add narrow server-side RPCs or server routes that verify ownership, exam window, attempt state, idempotency and server-side scoring.
- The first dashboard UI currently uses a clearly labelled preview mode and displays no invented live figures.
- School self-registration, payment checkout, signed payment webhooks, teacher/student invitations and student login broker are not included yet.
- Run cross-tenant security tests with two sample schools before any production launch.

## 5. Environment separation

Maintain three distinct environments: local development, preview/staging with fake or anonymized school data, and production only after security, privacy, backup, restore and load testing.

Do not copy real student data to personal development projects. Confirm the school’s legal basis, privacy notice and data processing agreement before handling actual student data.