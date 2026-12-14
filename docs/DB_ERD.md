# RA-CBT SaaS — Database Relationship Map

This file is a compact relationship reference for the initial migration.

## Tenant and identity
- auth.users 1—1 profiles
- auth.users 1—0/1 platform_admins
- schools 1—N school_memberships N—1 auth.users
- schools 1—N students
- auth.users 1—0/1 students (optional student login identity)

## Academic structure
- schools 1—N academic_years
- academic_years 1—N classes
- schools 1—N subjects
- students N—N classes over time through student_class_enrollments
- academic_years 1—N student_class_enrollments

## Question authoring
- schools 1—N question_banks
- question_banks 1—N questions
- subjects 1—N questions
- questions 1—N question_options
- questions 1—1 question_answer_keys
- question_answer_keys.correct_option_id references an option belonging to the same question

## Exams
- schools 1—N exams
- academic_years 1—N exams
- subjects 1—N exams
- exams N—N classes through exam_targets
- exams N—N questions through exam_questions
- exams 1—N exam_sessions
- exam_sessions 1—N exam_attempts
- students 1—N exam_attempts
- exam_attempts 1—N exam_answers
- exam_attempts 1—N exam_violation_logs
- exams 1—N exam_item_analyses

## SaaS operations
- plans 1—N school_subscriptions
- schools 1—N school_subscriptions
- school_subscriptions 1—N payments
- schools 1—N audit_logs
- auth.users 1—N audit_logs as actor

## Important invariants
- Tenant-owned records include school_id.
- Composite foreign keys prevent linking a school A exam to a school B question/class.
- RLS is enabled on all app tables in the initial migration.
- Correct answer IDs are not stored on question_options.
- Answer keys are staff-only. Student exam payload is generated through a server-controlled projection.
- Student write access to attempts/answers is not granted directly by the initial migration; implement narrowly scoped server workflows/RPCs.
