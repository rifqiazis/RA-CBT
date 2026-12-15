import type { SupabaseClient } from '@supabase/supabase-js';
import type { EducationLevel, SchoolStatus } from '@/lib/supabase/database.types';

export interface PlatformOverviewCounts {
  totalSchools: number;
  activeSchools: number;
  trialSchools: number;
  suspendedSchools: number;
  activeSubscriptions: number;
  registeredStudents: number;
  pendingPayments: number;
}

export interface PlatformRecentSchool {
  id: string;
  name: string;
  schoolCode: string;
  npsn: string | null;
  educationLevels: EducationLevel[];
  status: SchoolStatus;
  city: string | null;
  province: string | null;
  createdAt: string;
}

export interface PlatformAuditActivityItem {
  id: number;
  action: string;
  resourceType: string;
  resourceId: string | null;
  schoolId: string | null;
  schoolName: string | null;
  schoolCode: string | null;
  actorUserId: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface PlatformDashboardOverviewData {
  counts: PlatformOverviewCounts;
  recentSchools: PlatformRecentSchool[];
  recentAuditActivities: PlatformAuditActivityItem[];
}

export type PlatformDashboardOverviewResult =
  | {
      ok: true;
      data: PlatformDashboardOverviewData;
    }
  | {
      ok: false;
      error: string;
    };

interface RawRecentSchoolRow {
  id: string;
  name: string;
  school_code: string;
  npsn: string | null;
  education_levels: EducationLevel[] | null;
  status: SchoolStatus;
  city: string | null;
  province: string | null;
  created_at: string;
}

interface RawAuditLogRow {
  id: number;
  school_id: string | null;
  actor_user_id: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  created_at: string;
  schools?:
    | { name: string; school_code: string }
    | Array<{ name: string; school_code: string }>
    | null;
}

/**
 * Queries aggregate platform metrics, recent schools, and recent audit activity
 * strictly through the authenticated user's RLS-enforced Supabase SSR client.
 *
 * Security invariants:
 * - Student count uses `head: true, count: 'exact'` so ZERO student PII rows are fetched.
 * - Never accesses assessment answer-key tables.
 * - Surfaces database errors explicitly rather than returning fake `0` metrics.
 */
export async function fetchPlatformDashboardOverview(
  supabase: Pick<SupabaseClient, 'from'>
): Promise<PlatformDashboardOverviewResult> {
  const [
    totalSchoolsRes,
    activeSchoolsRes,
    trialSchoolsRes,
    suspendedSchoolsRes,
    activeSubscriptionsRes,
    registeredStudentsRes,
    pendingPaymentsRes,
    recentSchoolsRes,
    recentAuditRes,
  ] = await Promise.all([
    supabase.from('schools').select('id', { count: 'exact', head: true }),
    supabase
      .from('schools')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase
      .from('schools')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'trial'),
    supabase
      .from('schools')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'suspended'),
    supabase
      .from('school_subscriptions')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'active'),
    supabase.from('students').select('id', { count: 'exact', head: true }),
    supabase
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending'),
    supabase
      .from('schools')
      .select(
        'id, name, school_code, npsn, education_levels, status, city, province, created_at'
      )
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('audit_logs')
      .select(
        'id, school_id, actor_user_id, action, resource_type, resource_id, created_at, schools(name, school_code)'
      )
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const queryErrors = [
    totalSchoolsRes.error,
    activeSchoolsRes.error,
    trialSchoolsRes.error,
    suspendedSchoolsRes.error,
    activeSubscriptionsRes.error,
    registeredStudentsRes.error,
    pendingPaymentsRes.error,
    recentSchoolsRes.error,
    recentAuditRes.error,
  ].filter(Boolean);

  if (queryErrors.length > 0) {
    return {
      ok: false,
      error:
        'Gagal memuat metrik dashboard dari Supabase PostgreSQL. Pastikan migrasi skema awal telah diterapkan dan kebijakan RLS aktif.',
    };
  }

  const rawRecentSchools = (recentSchoolsRes.data ?? []) as RawRecentSchoolRow[];
  const recentSchools: PlatformRecentSchool[] = rawRecentSchools.map((row) => ({
    id: row.id,
    name: row.name,
    schoolCode: row.school_code,
    npsn: row.npsn,
    educationLevels: Array.isArray(row.education_levels) ? row.education_levels : [],
    status: row.status,
    city: row.city,
    province: row.province,
    createdAt: row.created_at,
  }));

  const rawAuditRows = (recentAuditRes.data ?? []) as RawAuditLogRow[];
  const actorIds = Array.from(
    new Set(
      rawAuditRows
        .map((row) => row.actor_user_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
    )
  );

  const actorNamesById = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: profileRows } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', actorIds);

    (profileRows ?? []).forEach((profile: { id: string; full_name: string }) => {
      if (profile?.id && profile?.full_name) {
        actorNamesById.set(profile.id, profile.full_name);
      }
    });
  }

  const recentAuditActivities: PlatformAuditActivityItem[] = rawAuditRows.map((row) => {
    const joinedSchool = Array.isArray(row.schools) ? row.schools[0] : row.schools;
    return {
      id: row.id,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      schoolId: row.school_id,
      schoolName: joinedSchool?.name ?? null,
      schoolCode: joinedSchool?.school_code ?? null,
      actorUserId: row.actor_user_id,
      actorName: row.actor_user_id ? actorNamesById.get(row.actor_user_id) ?? null : null,
      createdAt: row.created_at,
    };
  });

  return {
    ok: true,
    data: {
      counts: {
        totalSchools: totalSchoolsRes.count ?? 0,
        activeSchools: activeSchoolsRes.count ?? 0,
        trialSchools: trialSchoolsRes.count ?? 0,
        suspendedSchools: suspendedSchoolsRes.count ?? 0,
        activeSubscriptions: activeSubscriptionsRes.count ?? 0,
        registeredStudents: registeredStudentsRes.count ?? 0,
        pendingPayments: pendingPaymentsRes.count ?? 0,
      },
      recentSchools,
      recentAuditActivities,
    },
  };
}
