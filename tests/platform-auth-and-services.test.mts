import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  assertPublishableKeySafe,
  getSupabasePublicEnv,
  SupabaseConfigurationError,
  tryGetSupabasePublicEnv,
} from '../src/lib/supabase/env.ts';
import {
  evaluatePlatformRouteAccess,
  sanitizePlatformRedirectPath,
  updateSession,
} from '../src/lib/supabase/proxy.ts';
import { NextRequest } from 'next/server';
import {
  authenticatePlatformAdminWithPassword,
  verifyPlatformAdmin,
} from '../src/lib/platform/auth.ts';
import { fetchPlatformDashboardOverview } from '../src/lib/platform/dashboard.ts';
import {
  fetchPlatformSchoolDetail,
  fetchPlatformSchoolsList,
  isValidUuid,
  normalizePageNumber,
  normalizeSchoolStatusFilter,
  sanitizeSchoolSearchQuery,
} from '../src/lib/platform/schools.ts';

function encodeJwtPayload(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
    'base64url'
  );
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${header}.${body}.signature`;
}

interface MockTableState {
  rows?: Array<Record<string, unknown>>;
  error?: { message: string } | null;
}

/**
 * Lightweight chainable Supabase PostgREST mock for unit-testing server auth,
 * dashboard metric aggregation, and school search/filter/pagination services.
 */
function createMockSupabaseClient(options: {
  claims?: Record<string, unknown> | null;
  claimsError?: { message: string } | null;
  signInHandler?: (creds: {
    email: string;
    password: string;
  }) => Promise<{ error: { message: string } | null }>;
  tables?: Record<string, MockTableState>;
  onSelect?: (info: {
    table: string;
    columns: string;
    head: boolean;
    filters: Array<{ op: string; col?: string; val: unknown }>;
  }) => void;
}) {
  let activeClaims = options.claims ?? null;

  return {
    auth: {
      async getClaims() {
        if (options.claimsError) {
          return { data: null, error: options.claimsError };
        }
        if (!activeClaims) {
          return { data: null, error: null };
        }
        return {
          data: {
            claims: activeClaims,
            header: { alg: 'ES256', typ: 'JWT' },
            signature: new Uint8Array([1, 2, 3]),
          },
          error: null,
        };
      },
      async signInWithPassword(creds: { email: string; password: string }) {
        if (options.signInHandler) {
          const res = await options.signInHandler(creds);
          return { data: {}, error: res.error };
        }
        return { data: {}, error: null };
      },
      setMockClaims(nextClaims: Record<string, unknown> | null) {
        activeClaims = nextClaims;
      },
    },
    from(table: string) {
      const state = options.tables?.[table] ?? { rows: [], error: null };
      let selectedCols = '*';
      let countRequested = false;
      let headOnly = false;
      let rangeBounds: [number, number] | null = null;
      let limitCount: number | null = null;
      let orderSpec: { col: string; ascending: boolean } | null = null;
      const filters: Array<{ op: string; col?: string; val: unknown }> = [];

      const execute = () => {
        options.onSelect?.({
          table,
          columns: selectedCols,
          head: headOnly,
          filters: [...filters],
        });

        if (state.error) {
          return { data: null, count: null, error: state.error };
        }

        let rows = [...(state.rows ?? [])];

        for (const f of filters) {
          if (f.op === 'eq' && f.col) {
            rows = rows.filter((r) => r[f.col!] === f.val);
          } else if (f.op === 'in' && f.col && Array.isArray(f.val)) {
            const set = new Set(f.val);
            rows = rows.filter((r) => set.has(r[f.col!]));
          } else if (f.op === 'or' && typeof f.val === 'string') {
            const needleMatch = f.val.match(/ilike\."%([^"]+)%"/);
            if (needleMatch) {
              const needle = needleMatch[1].toLowerCase();
              rows = rows.filter((r) =>
                ['name', 'npsn', 'school_code'].some((k) =>
                  String(r[k] ?? '')
                    .toLowerCase()
                    .includes(needle)
                )
              );
            }
          }
        }

        if (orderSpec) {
          const { col, ascending } = orderSpec;
          rows.sort((a, b) => {
            const av = String(a[col] ?? '');
            const bv = String(b[col] ?? '');
            return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
          });
        }

        const totalFiltered = rows.length;

        if (rangeBounds) {
          rows = rows.slice(rangeBounds[0], rangeBounds[1] + 1);
        } else if (limitCount != null) {
          rows = rows.slice(0, limitCount);
        }

        return {
          data: headOnly ? null : rows,
          count: countRequested ? totalFiltered : null,
          error: null,
        };
      };

      const builder = {
        select(cols = '*', opts?: { count?: 'exact'; head?: boolean }) {
          selectedCols = cols;
          countRequested = opts?.count === 'exact';
          headOnly = Boolean(opts?.head);
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push({ op: 'eq', col, val });
          return builder;
        },
        in(col: string, val: unknown[]) {
          filters.push({ op: 'in', col, val });
          return builder;
        },
        or(expr: string) {
          filters.push({ op: 'or', val: expr });
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderSpec = { col, ascending: opts?.ascending ?? true };
          return builder;
        },
        range(from: number, to: number) {
          rangeBounds = [from, to];
          return builder;
        },
        limit(n: number) {
          limitCount = n;
          return builder;
        },
        async maybeSingle() {
          const res = execute();
          if (res.error) return { data: null, error: res.error };
          return { data: res.data?.[0] ?? null, error: null };
        },
        then<TResult1 = ReturnType<typeof execute>, TResult2 = never>(
          onfulfilled?: ((value: ReturnType<typeof execute>) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
        ) {
          return Promise.resolve(execute()).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };
}

test('Supabase environment validation accepts publishable key and rejects secret/service_role keys', () => {
  const valid = getSupabasePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: 'https://staging-ref.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key_123',
  });
  assert.equal(valid.url, 'https://staging-ref.supabase.co');
  assert.equal(valid.publishableKey, 'sb_publishable_test_key_123');

  const missing = tryGetSupabasePublicEnv({
    NEXT_PUBLIC_SUPABASE_URL: '',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
  });
  assert.equal(missing.ok, false);

  assert.throws(
    () => assertPublishableKeySafe('sb_secret_DO_NOT_EXPOSE_123'),
    SupabaseConfigurationError
  );

  const serviceRoleJwt = encodeJwtPayload({
    role: 'service_role',
    iss: 'supabase',
  });
  assert.throws(
    () =>
      getSupabasePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'https://staging-ref.supabase.co',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: serviceRoleJwt,
      }),
    SupabaseConfigurationError
  );
});

test('Static security audit: no service_role keys, hardcoded admin credentials, or answer-key leaks in platform code', () => {
  const projectRoot = path.resolve(import.meta.dirname, '..');
  const dirsToScan = [
    path.join(projectRoot, 'src/lib/supabase'),
    path.join(projectRoot, 'src/lib/platform'),
    path.join(projectRoot, 'src/app/platform'),
    path.join(projectRoot, 'src/components/platform'),
  ];

  const scannedFiles: string[] = [path.join(projectRoot, 'src/proxy.ts')];
  const collectFiles = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) collectFiles(fullPath);
      else if (/\.(ts|tsx)$/.test(entry.name)) scannedFiles.push(fullPath);
    }
  };
  dirsToScan.forEach(collectFiles);

  assert.ok(scannedFiles.length >= 12, 'Expected all platform files to be scanned');

  for (const filePath of scannedFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(projectRoot, filePath);

    assert.equal(
      content.includes('SUPABASE_SERVICE_ROLE_KEY'),
      false,
      `${rel} must never reference SUPABASE_SERVICE_ROLE_KEY`
    );
    assert.equal(
      content.includes('question_answer_keys'),
      false,
      `${rel} must never query question_answer_keys`
    );
    assert.equal(
      content.includes('admin123') || content.includes('password123'),
      false,
      `${rel} must never contain hardcoded credentials`
    );
  }
});

test('verifyPlatformAdmin authorizes verified platform_admins member and blocks unauthenticated or non-admin roles', async () => {
  const adminUserId = '11111111-1111-4111-8111-111111111111';
  const teacherUserId = '22222222-2222-4222-8222-222222222222';

  // 1. Unauthenticated user
  const unauthClient = createMockSupabaseClient({ claims: null });
  const unauthRes = await verifyPlatformAdmin(unauthClient as never);
  assert.equal(unauthRes.status, 'unauthenticated');

  // 2. Authorized platform admin
  const adminClient = createMockSupabaseClient({
    claims: { sub: adminUserId, email: 'superadmin@racbt.id', role: 'authenticated' },
    tables: {
      platform_admins: {
        rows: [{ user_id: adminUserId, created_at: '2026-12-14T01:00:00Z' }],
      },
      profiles: {
        rows: [{ id: adminUserId, full_name: 'Rifqi Operator' }],
      },
    },
  });
  const adminRes = await verifyPlatformAdmin(adminClient as never);
  assert.equal(adminRes.status, 'authorized');
  if (adminRes.status === 'authorized') {
    assert.equal(adminRes.admin.userId, adminUserId);
    assert.equal(adminRes.admin.email, 'superadmin@racbt.id');
    assert.equal(adminRes.admin.fullName, 'Rifqi Operator');
  }

  // 3. Adversarial privilege escalation attempt: Teacher/School Admin with forged user_metadata & app_metadata
  const forgedMetadataClient = createMockSupabaseClient({
    claims: {
      sub: teacherUserId,
      email: 'guru@smpn1.sch.id',
      role: 'authenticated',
      user_metadata: { role: 'platform_admin', is_super_admin: true },
      app_metadata: { role: 'platform_admin', school_id: 'aaaa-bbbb' },
    },
    tables: {
      platform_admins: {
        rows: [{ user_id: adminUserId, created_at: '2026-12-14T01:00:00Z' }],
      },
    },
  });
  const forgedRes = await verifyPlatformAdmin(forgedMetadataClient as never);
  assert.equal(forgedRes.status, 'unauthorized');
  if (forgedRes.status === 'unauthorized') {
    assert.equal(forgedRes.userId, teacherUserId);
    assert.equal(forgedRes.email, 'guru@smpn1.sch.id');
  }

  // 4. Database failure fails closed (never authorizes)
  const dbErrorClient = createMockSupabaseClient({
    claims: { sub: adminUserId, email: 'superadmin@racbt.id' },
    tables: {
      platform_admins: {
        error: { message: 'relation public.platform_admins does not exist' },
      },
    },
  });
  const dbErrorRes = await verifyPlatformAdmin(dbErrorClient as never);
  assert.equal(dbErrorRes.status, 'error');
});

test('authenticatePlatformAdminWithPassword validates credentials and enforces platform_admins membership', async () => {
  const adminId = '11111111-1111-4111-8111-111111111111';
  const schoolAdminId = '33333333-3333-4333-8333-333333333333';

  const mock = createMockSupabaseClient({
    claims: null,
    async signInHandler({ email, password }) {
      if (email === 'operator@racbt.id' && password === 'CorrectHorseBatteryStaple!9') {
        mock.auth.setMockClaims({ sub: adminId, email });
        return { error: null };
      }
      if (email === 'kepsek@sman1.sch.id' && password === 'SchoolPass!9') {
        mock.auth.setMockClaims({ sub: schoolAdminId, email });
        return { error: null };
      }
      mock.auth.setMockClaims(null);
      return { error: { message: 'Invalid login credentials' } };
    },
    tables: {
      platform_admins: {
        rows: [{ user_id: adminId, created_at: '2026-12-14T00:00:00Z' }],
      },
      profiles: {
        rows: [{ id: adminId, full_name: 'Operator Utama' }],
      },
    },
  });

  // Empty credentials rejected
  const emptyRes = await authenticatePlatformAdminWithPassword(mock as never, {
    email: '',
    password: '',
  });
  assert.equal(emptyRes.status, 'invalid_credentials');

  // Wrong password rejected
  const badPassRes = await authenticatePlatformAdminWithPassword(mock as never, {
    email: 'operator@racbt.id',
    password: 'wrong-password',
  });
  assert.equal(badPassRes.status, 'invalid_credentials');

  // Valid Supabase user who is a School Admin (not Platform Admin) -> unauthorized
  const nonAdminRes = await authenticatePlatformAdminWithPassword(mock as never, {
    email: 'kepsek@sman1.sch.id',
    password: 'SchoolPass!9',
  });
  assert.equal(nonAdminRes.status, 'unauthorized');

  // Valid Platform Admin -> authorized
  const okRes = await authenticatePlatformAdminWithPassword(mock as never, {
    email: '  OPERATOR@racbt.id ',
    password: 'CorrectHorseBatteryStaple!9',
  });
  assert.equal(okRes.status, 'authorized');
});

test('Proxy route access decisions and open-redirect sanitization protect /platform without breaking CBT routes', () => {
  // Open-redirect protection
  assert.equal(sanitizePlatformRedirectPath('https://evil.com/phish'), '/platform');
  assert.equal(sanitizePlatformRedirectPath('//evil.com/platform'), '/platform');
  assert.equal(sanitizePlatformRedirectPath('/platform\\@evil.com'), '/platform');
  assert.equal(sanitizePlatformRedirectPath('/teacher'), '/platform');
  assert.equal(sanitizePlatformRedirectPath('/platform/login'), '/platform');
  assert.equal(sanitizePlatformRedirectPath('/platform/unauthorized'), '/platform');
  assert.equal(
    sanitizePlatformRedirectPath('/platform/schools?status=active&page=2'),
    '/platform/schools?status=active&page=2'
  );

  // Non-platform CBT routes are untouched
  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/student',
      search: '',
      userId: null,
      platformAdminLookup: 'not_checked',
    }),
    { action: 'allow' }
  );

  // Unauthenticated access to /platform and /platform/schools redirects to /platform/login
  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/platform',
      search: '',
      userId: null,
      platformAdminLookup: 'not_checked',
    }),
    { action: 'redirect', destination: '/platform/login' }
  );

  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/platform/schools',
      search: '?status=trial',
      userId: null,
      platformAdminLookup: 'not_checked',
    }),
    {
      action: 'redirect',
      destination: '/platform/login?next=%2Fplatform%2Fschools%3Fstatus%3Dtrial',
    }
  );

  // Authenticated non-admin redirects to /platform/unauthorized
  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/platform/schools',
      search: '',
      userId: 'non-admin-uuid',
      platformAdminLookup: 'not_admin',
    }),
    { action: 'redirect', destination: '/platform/unauthorized' }
  );

  // Verified platform admin allowed onto /platform/schools and redirected away from /platform/login
  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/platform/schools',
      search: '',
      userId: 'admin-uuid',
      platformAdminLookup: 'is_admin',
    }),
    { action: 'allow' }
  );

  assert.deepEqual(
    evaluatePlatformRouteAccess({
      pathname: '/platform/login',
      search: '?next=%2Fplatform%2Fschools',
      userId: 'admin-uuid',
      platformAdminLookup: 'is_admin',
    }),
    { action: 'redirect', destination: '/platform/schools' }
  );
});

test('Next.js 16 proxy updateSession redirects unauthenticated /platform requests when configured and preserves legacy routes', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  try {
    // 1. Unconfigured env: passes through without crashing legacy or platform routes
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    const legacyRes = await updateSession(new NextRequest('http://localhost:3000/student'));
    assert.equal(legacyRes.status, 200);

    // 2. Configured env with no auth cookies: redirects /platform/schools -> /platform/login
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://staging-project.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_valid_test_key';

    const protectedRes = await updateSession(
      new NextRequest('http://localhost:3000/platform/schools?status=active')
    );
    assert.equal(protectedRes.status, 307);
    assert.equal(
      protectedRes.headers.get('location'),
      'http://localhost:3000/platform/login?next=%2Fplatform%2Fschools%3Fstatus%3Dactive'
    );

    const loginPageRes = await updateSession(
      new NextRequest('http://localhost:3000/platform/login')
    );
    assert.equal(loginPageRes.status, 200);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;

    if (prevKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
  }
});

test('Dashboard overview service aggregates live counts with head-only student privacy and surfaces DB errors', async () => {
  const selectCalls: Array<{ table: string; columns: string; head: boolean }> = [];

  const mock = createMockSupabaseClient({
    onSelect(info) {
      selectCalls.push({ table: info.table, columns: info.columns, head: info.head });
    },
    tables: {
      schools: {
        rows: [
          {
            id: 'a1111111-1111-4111-8111-111111111111',
            name: 'SMP Negeri 1 Bandung',
            school_code: 'SMPN1-BDG',
            npsn: '20219001',
            education_levels: ['SMP'],
            status: 'active',
            city: 'Bandung',
            province: 'Jawa Barat',
            created_at: '2026-12-10T08:00:00Z',
          },
          {
            id: 'b2222222-2222-4222-8222-222222222222',
            name: 'SMA Harapan Surabaya',
            school_code: 'SMAH-SBY',
            npsn: '20532002',
            education_levels: ['SMA', 'SMK'],
            status: 'trial',
            city: 'Surabaya',
            province: 'Jawa Timur',
            created_at: '2026-12-12T08:00:00Z',
          },
          {
            id: 'c3333333-3333-4333-8333-333333333333',
            name: 'SMK Nusantara Medan',
            school_code: 'SMKN-MDN',
            npsn: '10210003',
            education_levels: ['SMK'],
            status: 'suspended',
            city: 'Medan',
            province: 'Sumatera Utara',
            created_at: '2026-12-11T08:00:00Z',
          },
        ],
      },
      school_subscriptions: {
        rows: [
          { id: 'sub-1', status: 'active' },
          { id: 'sub-2', status: 'trial' },
        ],
      },
      students: {
        rows: [
          { id: 'stu-1', nisn: '0090001', full_name: 'Private Student 1' },
          { id: 'stu-2', nisn: '0090002', full_name: 'Private Student 2' },
          { id: 'stu-3', nisn: '0090003', full_name: 'Private Student 3' },
          { id: 'stu-4', nisn: '0090004', full_name: 'Private Student 4' },
        ],
      },
      payments: {
        rows: [
          { id: 'pay-1', status: 'pending' },
          { id: 'pay-2', status: 'pending' },
          { id: 'pay-3', status: 'paid' },
        ],
      },
      audit_logs: {
        rows: [
          {
            id: 101,
            school_id: 'a1111111-1111-4111-8111-111111111111',
            actor_user_id: '11111111-1111-4111-8111-111111111111',
            action: 'school.activated',
            resource_type: 'school',
            resource_id: 'SMPN1-BDG',
            created_at: '2026-12-13T10:00:00Z',
            schools: { name: 'SMP Negeri 1 Bandung', school_code: 'SMPN1-BDG' },
          },
        ],
      },
      profiles: {
        rows: [
          {
            id: '11111111-1111-4111-8111-111111111111',
            full_name: 'Operator RA-CBT',
          },
        ],
      },
    },
  });

  const result = await fetchPlatformDashboardOverview(mock as never);
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.data.counts, {
      totalSchools: 3,
      activeSchools: 1,
      trialSchools: 1,
      suspendedSchools: 1,
      activeSubscriptions: 1,
      registeredStudents: 4,
      pendingPayments: 2,
    });
    assert.equal(result.data.recentSchools.length, 3);
    assert.equal(result.data.recentAuditActivities.length, 1);
    assert.equal(result.data.recentAuditActivities[0].actorName, 'Operator RA-CBT');
  }

  // Verify students table was queried strictly with head: true (no student PII rows fetched)
  const studentCalls = selectCalls.filter((c) => c.table === 'students');
  assert.equal(studentCalls.length, 1);
  assert.equal(studentCalls[0].head, true);
  assert.equal(studentCalls[0].columns, 'id');

  // Verify database errors are never masked as 0 counts
  const failingMock = createMockSupabaseClient({
    tables: {
      schools: { error: { message: 'connection refused' } },
    },
  });
  const failRes = await fetchPlatformDashboardOverview(failingMock as never);
  assert.equal(failRes.ok, false);
});

test('Schools management service supports sanitized search, status filter, pagination, subscription priority, and UUID detail safety', async () => {
  assert.equal(
    sanitizeSchoolSearchQuery('  SMPN 1",status.eq.active,name.ilike."%hack  '),
    'SMPN 1 status.eq.active name.ilike. hack'
  );
  assert.equal(normalizeSchoolStatusFilter('ACTIVE'), 'active');
  assert.equal(normalizeSchoolStatusFilter('unknown_status'), 'all');
  assert.equal(normalizePageNumber('-4'), 1);
  assert.equal(normalizePageNumber('3'), 3);
  assert.equal(isValidUuid('not-a-uuid'), false);
  assert.equal(isValidUuid('a1111111-1111-4111-8111-111111111111'), true);

  const schoolRows = [
    {
      id: 'a1111111-1111-4111-8111-111111111111',
      name: 'SMP Negeri 1 Bandung',
      npsn: '20219001',
      school_code: 'SMPN1-BDG',
      education_levels: ['SMP'],
      city: 'Bandung',
      province: 'Jawa Barat',
      status: 'active',
      email: 'info@smpn1bdg.sch.id',
      phone: '022-123456',
      address: 'Jl. Kesatriaan No. 12',
      timezone: 'Asia/Jakarta',
      created_at: '2026-12-10T08:00:00Z',
      updated_at: '2026-12-13T08:00:00Z',
    },
    {
      id: 'b2222222-2222-4222-8222-222222222222',
      name: 'SMA Harapan Surabaya',
      npsn: '20532002',
      school_code: 'SMAH-SBY',
      education_levels: ['SMA'],
      city: 'Surabaya',
      province: 'Jawa Timur',
      status: 'active',
      email: null,
      phone: null,
      address: null,
      timezone: 'Asia/Jakarta',
      created_at: '2026-12-11T08:00:00Z',
      updated_at: '2026-12-11T08:00:00Z',
    },
    {
      id: 'c3333333-3333-4333-8333-333333333333',
      name: 'SMK Negeri 2 Yogyakarta',
      npsn: '20403003',
      school_code: 'SMKN2-YGY',
      education_levels: ['SMK'],
      city: 'Yogyakarta',
      province: 'DI Yogyakarta',
      status: 'trial',
      email: null,
      phone: null,
      address: null,
      timezone: 'Asia/Jakarta',
      created_at: '2026-12-12T08:00:00Z',
      updated_at: '2026-12-12T08:00:00Z',
    },
  ];

  const mock = createMockSupabaseClient({
    tables: {
      schools: { rows: schoolRows },
      school_subscriptions: {
        rows: [
          {
            id: 'sub-old-expired',
            school_id: 'a1111111-1111-4111-8111-111111111111',
            status: 'expired',
            starts_at: '2025-01-01T00:00:00Z',
            ends_at: '2025-12-31T00:00:00Z',
            trial_ends_at: null,
            created_at: '2025-01-01T00:00:00Z',
            plans: {
              code: 'STARTER',
              name: 'Starter',
              billing_period: 'yearly',
              price_idr: 3000000,
              max_students: 500,
              max_teachers: 30,
            },
          },
          {
            id: 'sub-current-active',
            school_id: 'a1111111-1111-4111-8111-111111111111',
            status: 'active',
            starts_at: '2026-01-01T00:00:00Z',
            ends_at: '2026-12-31T00:00:00Z',
            trial_ends_at: null,
            created_at: '2026-01-01T00:00:00Z',
            plans: {
              code: 'PRO',
              name: 'Pro School',
              billing_period: 'yearly',
              price_idr: 6500000,
              max_students: 1200,
              max_teachers: 80,
            },
          },
        ],
      },
      school_memberships: {
        rows: [
          {
            id: 'mem-1',
            school_id: 'a1111111-1111-4111-8111-111111111111',
            user_id: 'u-admin-a',
            role: 'school_admin',
            status: 'active',
            created_at: '2026-12-10T09:00:00Z',
          },
        ],
      },
      students: {
        rows: [
          {
            id: 'st-1',
            school_id: 'a1111111-1111-4111-8111-111111111111',
            status: 'active',
          },
          {
            id: 'st-2',
            school_id: 'a1111111-1111-4111-8111-111111111111',
            status: 'graduated',
          },
        ],
      },
    },
  });

  // Paginated list (pageSize = 2, status = active -> 2 active schools total)
  const activePage1 = await fetchPlatformSchoolsList(mock as never, {
    status: 'active',
    page: 1,
    pageSize: 1,
  });
  assert.equal(activePage1.ok, true);
  if (activePage1.ok) {
    assert.equal(activePage1.data.pagination.totalCount, 2);
    assert.equal(activePage1.data.pagination.totalPages, 2);
    assert.equal(activePage1.data.pagination.hasNextPage, true);
    assert.equal(activePage1.data.pagination.hasPreviousPage, false);
    assert.equal(activePage1.data.schools.length, 1);
  }

  // Search by NPSN resolves exact school and prioritizes active subscription over expired
  const searchRes = await fetchPlatformSchoolsList(mock as never, {
    query: '20219001',
  });
  assert.equal(searchRes.ok, true);
  if (searchRes.ok) {
    assert.equal(searchRes.data.schools.length, 1);
    assert.equal(searchRes.data.schools[0].schoolCode, 'SMPN1-BDG');
    assert.deepEqual(searchRes.data.schools[0].educationLevels, ['SMP']);
    assert.equal(searchRes.data.schools[0].subscription?.status, 'active');
    assert.equal(searchRes.data.schools[0].subscription?.planName, 'Pro School');
  }

  // Invalid UUID on detail returns null without database error
  const invalidUuidDetail = await fetchPlatformSchoolDetail(mock as never, 'invalid-id');
  assert.deepEqual(invalidUuidDetail, { ok: true, data: null });

  // Valid UUID returns full school detail with aggregate student counts (no PII rows)
  const detail = await fetchPlatformSchoolDetail(
    mock as never,
    'a1111111-1111-4111-8111-111111111111'
  );
  assert.equal(detail.ok, true);
  if (detail.ok && detail.data) {
    assert.equal(detail.data.school.name, 'SMP Negeri 1 Bandung');
    assert.equal(detail.data.metrics.totalStudents, 2);
    assert.equal(detail.data.metrics.activeStudents, 1);
    assert.equal(detail.data.metrics.schoolAdmins, 1);
    assert.equal(detail.data.currentSubscription?.planCode, 'PRO');
    assert.equal(detail.data.subscriptionHistory.length, 2);
  }
});
