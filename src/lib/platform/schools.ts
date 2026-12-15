import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  BillingPeriod,
  EducationLevel,
  PaymentStatus,
  SchoolMembershipRole,
  SchoolMembershipStatus,
  SchoolStatus,
  SubscriptionStatus,
} from '@/lib/supabase/database.types';

export const SCHOOL_STATUS_VALUES: readonly SchoolStatus[] = [
  'active',
  'trial',
  'pending',
  'suspended',
  'cancelled',
] as const;

export type SchoolStatusFilter = 'all' | SchoolStatus;

export const DEFAULT_SCHOOLS_PAGE_SIZE = 10;
const MAX_SCHOOLS_PAGE_SIZE = 50;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function normalizeSchoolStatusFilter(raw?: string | null): SchoolStatusFilter {
  if (!raw || typeof raw !== 'string') {
    return 'all';
  }
  const normalized = raw.trim().toLowerCase();
  if ((SCHOOL_STATUS_VALUES as readonly string[]).includes(normalized)) {
    return normalized as SchoolStatus;
  }
  return 'all';
}

export function normalizePageNumber(raw?: string | number | null): number {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 1) return 1;
    return Math.min(10000, Math.floor(raw));
  }
  if (!raw || typeof raw !== 'string') {
    return 1;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return 1;
  }
  return Math.min(10000, parsed);
}

/**
 * Sanitizes free-text search queries before interpolation into PostgREST `.or()`
 * expressions so filter delimiters/wildcards cannot alter the filter AST.
 */
export function sanitizeSchoolSearchQuery(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  return raw
    .replace(/["\\(),%*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

export interface SchoolSubscriptionSummary {
  id: string;
  status: SubscriptionStatus;
  planCode: string | null;
  planName: string | null;
  billingPeriod: BillingPeriod | null;
  startsAt: string;
  endsAt: string | null;
  trialEndsAt: string | null;
}

export interface PlatformSchoolListItem {
  id: string;
  name: string;
  npsn: string | null;
  schoolCode: string;
  educationLevels: EducationLevel[];
  city: string | null;
  province: string | null;
  status: SchoolStatus;
  createdAt: string;
  subscription: SchoolSubscriptionSummary | null;
}

export interface PlatformSchoolsPagination {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  rangeStart: number;
  rangeEnd: number;
}

export interface PlatformSchoolsListData {
  schools: PlatformSchoolListItem[];
  pagination: PlatformSchoolsPagination;
  filters: {
    query: string;
    status: SchoolStatusFilter;
  };
}

export type PlatformSchoolsListResult =
  | {
      ok: true;
      data: PlatformSchoolsListData;
    }
  | {
      ok: false;
      error: string;
    };

interface RawSchoolListRow {
  id: string;
  name: string;
  npsn: string | null;
  school_code: string;
  education_levels: EducationLevel[] | null;
  city: string | null;
  province: string | null;
  status: SchoolStatus;
  created_at: string;
}

interface RawSubscriptionWithPlanRow {
  id: string;
  school_id: string;
  status: SubscriptionStatus;
  starts_at: string;
  ends_at: string | null;
  trial_ends_at: string | null;
  created_at: string;
  plans?:
    | {
        code: string;
        name: string;
        billing_period: BillingPeriod;
        price_idr?: number;
        max_students?: number;
        max_teachers?: number;
      }
    | Array<{
        code: string;
        name: string;
        billing_period: BillingPeriod;
        price_idr?: number;
        max_students?: number;
        max_teachers?: number;
      }>
    | null;
}

const SUBSCRIPTION_PRIORITY: Record<SubscriptionStatus, number> = {
  active: 6,
  trial: 5,
  past_due: 4,
  suspended: 3,
  expired: 2,
  cancelled: 1,
};

function pickPrimarySubscription(
  rows: RawSubscriptionWithPlanRow[]
): RawSubscriptionWithPlanRow | null {
  if (rows.length === 0) return null;
  return [...rows].sort((a, b) => {
    const priorityDiff =
      (SUBSCRIPTION_PRIORITY[b.status] ?? 0) - (SUBSCRIPTION_PRIORITY[a.status] ?? 0);
    if (priorityDiff !== 0) return priorityDiff;
    return b.created_at.localeCompare(a.created_at);
  })[0];
}

function toSubscriptionSummary(
  row: RawSubscriptionWithPlanRow
): SchoolSubscriptionSummary {
  const joinedPlan = Array.isArray(row.plans) ? row.plans[0] : row.plans;
  return {
    id: row.id,
    status: row.status,
    planCode: joinedPlan?.code ?? null,
    planName: joinedPlan?.name ?? null,
    billingPeriod: joinedPlan?.billing_period ?? null,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    trialEndsAt: row.trial_ends_at,
  };
}

export async function fetchPlatformSchoolsList(
  supabase: Pick<SupabaseClient, 'from'>,
  params: {
    query?: string | null;
    status?: string | null;
    page?: string | number | null;
    pageSize?: number;
  } = {}
): Promise<PlatformSchoolsListResult> {
  const searchQuery = sanitizeSchoolSearchQuery(params.query);
  const statusFilter = normalizeSchoolStatusFilter(params.status);
  const page = normalizePageNumber(params.page);
  const pageSize = Math.min(
    MAX_SCHOOLS_PAGE_SIZE,
    Math.max(1, Math.floor(params.pageSize ?? DEFAULT_SCHOOLS_PAGE_SIZE))
  );

  let builder = supabase
    .from('schools')
    .select(
      'id, name, npsn, school_code, education_levels, city, province, status, created_at',
      { count: 'exact' }
    );

  if (statusFilter !== 'all') {
    builder = builder.eq('status', statusFilter);
  }

  if (searchQuery.length > 0) {
    const quotedPattern = `"%${searchQuery}%"`;
    builder = builder.or(
      `name.ilike.${quotedPattern},npsn.ilike.${quotedPattern},school_code.ilike.${quotedPattern}`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const { data: schoolRows, count, error: schoolsError } = await builder
    .order('created_at', { ascending: false })
    .range(from, to);

  if (schoolsError) {
    return {
      ok: false,
      error:
        'Gagal memuat daftar sekolah dari Supabase PostgreSQL. Periksa koneksi database dan kebijakan RLS.',
    };
  }

  const typedSchools = (schoolRows ?? []) as RawSchoolListRow[];
  const subscriptionsBySchool = new Map<string, RawSubscriptionWithPlanRow[]>();

  if (typedSchools.length > 0) {
    const schoolIds = typedSchools.map((s) => s.id);
    const { data: subscriptionRows, error: subscriptionError } = await supabase
      .from('school_subscriptions')
      .select(
        'id, school_id, status, starts_at, ends_at, trial_ends_at, created_at, plans(code, name, billing_period)'
      )
      .in('school_id', schoolIds)
      .order('created_at', { ascending: false });

    if (subscriptionError) {
      return {
        ok: false,
        error: 'Gagal memuat status langganan sekolah dari database.',
      };
    }

    ((subscriptionRows ?? []) as RawSubscriptionWithPlanRow[]).forEach((row) => {
      const existing = subscriptionsBySchool.get(row.school_id) ?? [];
      existing.push(row);
      subscriptionsBySchool.set(row.school_id, existing);
    });
  }

  const schools: PlatformSchoolListItem[] = typedSchools.map((row) => {
    const subCandidates = subscriptionsBySchool.get(row.id) ?? [];
    const primarySub = pickPrimarySubscription(subCandidates);

    return {
      id: row.id,
      name: row.name,
      npsn: row.npsn,
      schoolCode: row.school_code,
      educationLevels: Array.isArray(row.education_levels) ? row.education_levels : [],
      city: row.city,
      province: row.province,
      status: row.status,
      createdAt: row.created_at,
      subscription: primarySub ? toSubscriptionSummary(primarySub) : null,
    };
  });

  const totalCount = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const rangeStart = totalCount === 0 || schools.length === 0 ? 0 : from + 1;
  const rangeEnd =
    totalCount === 0 || schools.length === 0
      ? 0
      : Math.min(totalCount, from + schools.length);

  return {
    ok: true,
    data: {
      schools,
      pagination: {
        page,
        pageSize,
        totalCount,
        totalPages,
        hasPreviousPage: page > 1,
        hasNextPage: page < totalPages && totalCount > 0,
        rangeStart,
        rangeEnd,
      },
      filters: {
        query: searchQuery,
        status: statusFilter,
      },
    },
  };
}

export interface PlatformSchoolDetailSubscription extends SchoolSubscriptionSummary {
  priceIdr: number | null;
  maxStudents: number | null;
  maxTeachers: number | null;
  createdAt: string;
}

export interface PlatformSchoolMemberItem {
  id: string;
  userId: string;
  fullName: string | null;
  role: SchoolMembershipRole;
  status: SchoolMembershipStatus;
  createdAt: string;
}

export interface PlatformSchoolPaymentItem {
  id: string;
  provider: string;
  providerReference: string | null;
  amountIdr: number;
  currency: string;
  status: PaymentStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface PlatformSchoolAuditItem {
  id: number;
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorUserId: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface PlatformSchoolDetailData {
  school: {
    id: string;
    name: string;
    npsn: string | null;
    schoolCode: string;
    educationLevels: EducationLevel[];
    email: string | null;
    phone: string | null;
    address: string | null;
    city: string | null;
    province: string | null;
    timezone: string;
    status: SchoolStatus;
    createdAt: string;
    updatedAt: string;
  };
  metrics: {
    totalStudents: number;
    activeStudents: number;
    totalMemberships: number;
    schoolAdmins: number;
    teachers: number;
    proctors: number;
    classesCount: number;
    examsCount: number;
  };
  activeAcademicYear: {
    id: string;
    name: string;
    startsOn: string;
    endsOn: string;
  } | null;
  currentSubscription: PlatformSchoolDetailSubscription | null;
  subscriptionHistory: PlatformSchoolDetailSubscription[];
  memberships: PlatformSchoolMemberItem[];
  recentPayments: PlatformSchoolPaymentItem[];
  recentAuditLogs: PlatformSchoolAuditItem[];
}

export type PlatformSchoolDetailResult =
  | {
      ok: true;
      data: PlatformSchoolDetailData | null;
    }
  | {
      ok: false;
      error: string;
    };

export async function fetchPlatformSchoolDetail(
  supabase: Pick<SupabaseClient, 'from'>,
  schoolId: string
): Promise<PlatformSchoolDetailResult> {
  const cleanId = schoolId.trim();
  if (!isValidUuid(cleanId)) {
    return {
      ok: true,
      data: null,
    };
  }

  const { data: schoolRow, error: schoolError } = await supabase
    .from('schools')
    .select(
      'id, name, npsn, school_code, education_levels, email, phone, address, city, province, timezone, status, created_at, updated_at'
    )
    .eq('id', cleanId)
    .maybeSingle();

  if (schoolError) {
    return {
      ok: false,
      error: 'Gagal memuat detail sekolah dari Supabase PostgreSQL.',
    };
  }

  if (!schoolRow) {
    return {
      ok: true,
      data: null,
    };
  }

  const [
    subscriptionsRes,
    membershipsRes,
    totalStudentsRes,
    activeStudentsRes,
    classesCountRes,
    examsCountRes,
    academicYearsRes,
    paymentsRes,
    auditLogsRes,
  ] = await Promise.all([
    supabase
      .from('school_subscriptions')
      .select(
        'id, school_id, status, starts_at, ends_at, trial_ends_at, created_at, plans(code, name, price_idr, billing_period, max_students, max_teachers)'
      )
      .eq('school_id', cleanId)
      .order('created_at', { ascending: false }),
    supabase
      .from('school_memberships')
      .select('id, user_id, role, status, created_at')
      .eq('school_id', cleanId)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', cleanId),
    supabase
      .from('students')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', cleanId)
      .eq('status', 'active'),
    supabase
      .from('classes')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', cleanId),
    supabase
      .from('exams')
      .select('id', { count: 'exact', head: true })
      .eq('school_id', cleanId),
    supabase
      .from('academic_years')
      .select('id, name, starts_on, ends_on, is_active')
      .eq('school_id', cleanId)
      .order('starts_on', { ascending: false })
      .limit(5),
    supabase
      .from('payments')
      .select(
        'id, provider, provider_reference, amount_idr, currency, status, paid_at, created_at'
      )
      .eq('school_id', cleanId)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('audit_logs')
      .select('id, actor_user_id, action, resource_type, resource_id, created_at')
      .eq('school_id', cleanId)
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  const errors = [
    subscriptionsRes.error,
    membershipsRes.error,
    totalStudentsRes.error,
    activeStudentsRes.error,
    classesCountRes.error,
    examsCountRes.error,
    academicYearsRes.error,
    paymentsRes.error,
    auditLogsRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    return {
      ok: false,
      error: 'Gagal memuat sebagian data operasional sekolah dari database.',
    };
  }

  const rawSubscriptions = (subscriptionsRes.data ?? []) as RawSubscriptionWithPlanRow[];
  const toDetailSubscription = (
    row: RawSubscriptionWithPlanRow
  ): PlatformSchoolDetailSubscription => {
    const joinedPlan = Array.isArray(row.plans) ? row.plans[0] : row.plans;
    return {
      ...toSubscriptionSummary(row),
      priceIdr:
        typeof joinedPlan?.price_idr === 'number'
          ? joinedPlan.price_idr
          : joinedPlan?.price_idr != null
            ? Number(joinedPlan.price_idr)
            : null,
      maxStudents: joinedPlan?.max_students ?? null,
      maxTeachers: joinedPlan?.max_teachers ?? null,
      createdAt: row.created_at,
    };
  };

  const subscriptionHistory = rawSubscriptions.map(toDetailSubscription);
  const primaryRawSub = pickPrimarySubscription(rawSubscriptions);
  const currentSubscription = primaryRawSub ? toDetailSubscription(primaryRawSub) : null;

  const rawMemberships = (membershipsRes.data ?? []) as Array<{
    id: string;
    user_id: string;
    role: SchoolMembershipRole;
    status: SchoolMembershipStatus;
    created_at: string;
  }>;

  const rawAudits = (auditLogsRes.data ?? []) as Array<{
    id: number;
    actor_user_id: string | null;
    action: string;
    resource_type: string;
    resource_id: string | null;
    created_at: string;
  }>;

  const profileIds = Array.from(
    new Set(
      [
        ...rawMemberships.map((m) => m.user_id),
        ...rawAudits.map((a) => a.actor_user_id),
      ].filter((uid): uid is string => typeof uid === 'string' && uid.length > 0)
    )
  );

  const profileNames = new Map<string, string>();
  if (profileIds.length > 0) {
    const { data: profileRows } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', profileIds);

    (profileRows ?? []).forEach((p: { id: string; full_name: string }) => {
      if (p?.id && p?.full_name) {
        profileNames.set(p.id, p.full_name);
      }
    });
  }

  const memberships: PlatformSchoolMemberItem[] = rawMemberships.map((row) => ({
    id: row.id,
    userId: row.user_id,
    fullName: profileNames.get(row.user_id) ?? null,
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  }));

  const activeMembers = rawMemberships.filter((m) => m.status === 'active');
  const schoolAdmins = activeMembers.filter((m) => m.role === 'school_admin').length;
  const teachers = activeMembers.filter((m) => m.role === 'teacher').length;
  const proctors = activeMembers.filter((m) => m.role === 'proctor').length;

  const rawYears = (academicYearsRes.data ?? []) as Array<{
    id: string;
    name: string;
    starts_on: string;
    ends_on: string;
    is_active: boolean;
  }>;
  const activeYearRow = rawYears.find((y) => y.is_active) ?? rawYears[0] ?? null;

  const recentPayments: PlatformSchoolPaymentItem[] = (
    (paymentsRes.data ?? []) as Array<{
      id: string;
      provider: string;
      provider_reference: string | null;
      amount_idr: number | string;
      currency: string;
      status: PaymentStatus;
      paid_at: string | null;
      created_at: string;
    }>
  ).map((p) => ({
    id: p.id,
    provider: p.provider,
    providerReference: p.provider_reference,
    amountIdr: typeof p.amount_idr === 'number' ? p.amount_idr : Number(p.amount_idr),
    currency: p.currency,
    status: p.status,
    paidAt: p.paid_at,
    createdAt: p.created_at,
  }));

  const recentAuditLogs: PlatformSchoolAuditItem[] = rawAudits.map((a) => ({
    id: a.id,
    action: a.action,
    resourceType: a.resource_type,
    resourceId: a.resource_id,
    actorUserId: a.actor_user_id,
    actorName: a.actor_user_id ? profileNames.get(a.actor_user_id) ?? null : null,
    createdAt: a.created_at,
  }));

  return {
    ok: true,
    data: {
      school: {
        id: schoolRow.id,
        name: schoolRow.name,
        npsn: schoolRow.npsn,
        schoolCode: schoolRow.school_code,
        educationLevels: Array.isArray(schoolRow.education_levels)
          ? (schoolRow.education_levels as EducationLevel[])
          : [],
        email: schoolRow.email,
        phone: schoolRow.phone,
        address: schoolRow.address,
        city: schoolRow.city,
        province: schoolRow.province,
        timezone: schoolRow.timezone,
        status: schoolRow.status as SchoolStatus,
        createdAt: schoolRow.created_at,
        updatedAt: schoolRow.updated_at,
      },
      metrics: {
        totalStudents: totalStudentsRes.count ?? 0,
        activeStudents: activeStudentsRes.count ?? 0,
        totalMemberships: rawMemberships.length,
        schoolAdmins,
        teachers,
        proctors,
        classesCount: classesCountRes.count ?? 0,
        examsCount: examsCountRes.count ?? 0,
      },
      activeAcademicYear: activeYearRow
        ? {
            id: activeYearRow.id,
            name: activeYearRow.name,
            startsOn: activeYearRow.starts_on,
            endsOn: activeYearRow.ends_on,
          }
        : null,
      currentSubscription,
      subscriptionHistory,
      memberships,
      recentPayments,
      recentAuditLogs,
    },
  };
}
