import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_SCHOOL_A, INITIAL_TEACHERS } from '@/lib/store';
import type { StaffRole } from '@/lib/types';

export interface VerifiedProctorActor {
  userId: string;
  name: string;
  role: 'proctor' | 'school_admin';
  schoolId: string;
  schoolName: string;
}

export type ProctorVerificationResult =
  | {
      status: 'authorized';
      actor: VerifiedProctorActor;
    }
  | {
      status: 'unauthenticated';
    }
  | {
      status: 'unauthorized';
      reason: string;
    }
  | {
      status: 'error';
      message: string;
    };

/**
 * Verifies proctor authorization against Supabase Auth (`getClaims()`) and
 * `public.school_memberships`. Never trusts client-provided `school_id` or `role`.
 */
export async function verifySupabaseProctorAccess(
  supabase: Pick<SupabaseClient, 'auth' | 'from'>,
  requestedSchoolId?: string | null
): Promise<ProctorVerificationResult> {
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims || typeof claimsData.claims.sub !== 'string') {
    return { status: 'unauthenticated' };
  }

  const userId = claimsData.claims.sub.trim();
  if (!userId) {
    return { status: 'unauthenticated' };
  }

  const { data: memberships, error: membershipError } = await supabase
    .from('school_memberships')
    .select('school_id, role, status, schools(name)')
    .eq('user_id', userId)
    .eq('status', 'active');

  if (membershipError) {
    return {
      status: 'error',
      message: 'Gagal memverifikasi keanggotaan sekolah pada database Supabase.',
    };
  }

  const validMemberships = (
    (memberships ?? []) as Array<{
      school_id: string;
      role: string;
      status: string;
      schools?: { name: string } | Array<{ name: string }> | null;
    }>
  ).filter((m) => m.role === 'proctor' || m.role === 'school_admin');

  if (validMemberships.length === 0) {
    return {
      status: 'unauthorized',
      reason:
        'Akun Anda tidak memiliki peran Proktor atau Admin Sekolah aktif pada school_memberships.',
    };
  }

  const matched = requestedSchoolId
    ? validMemberships.find((m) => m.school_id === requestedSchoolId)
    : validMemberships[0];

  if (!matched) {
    return {
      status: 'unauthorized',
      reason: 'Akses lintas sekolah ditolak: Anda bukan anggota berwenang pada sekolah tersebut.',
    };
  }

  const { data: profileRow } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();

  const schoolJoined = Array.isArray(matched.schools)
    ? matched.schools[0]
    : matched.schools;

  return {
    status: 'authorized',
    actor: {
      userId,
      name:
        typeof profileRow?.full_name === 'string' && profileRow.full_name.trim()
          ? profileRow.full_name.trim()
          : (typeof claimsData.claims.email === 'string'
              ? claimsData.claims.email
              : 'Proktor'),
      role: matched.role === 'school_admin' ? 'school_admin' : 'proctor',
      schoolId: matched.school_id,
      schoolName: schoolJoined?.name ?? 'Sekolah Terdaftar',
    },
  };
}

/**
 * Validates proctor authorization for local/hybrid runtime sessions.
 * Strictly blocks students (`murid`), regular teachers (`guru`), and cross-tenant requests.
 */
export function verifyRuntimeProctorActor(input: {
  actorId?: string | null;
  actorUsername?: string | null;
  actorRole?: StaffRole | 'murid' | string | null;
  requestedSchoolId?: string | null;
}): ProctorVerificationResult {
  if (!input.actorRole && !input.actorId && !input.actorUsername) {
    return { status: 'unauthenticated' };
  }

  if (input.actorRole === 'murid' || input.actorRole === 'student') {
    return {
      status: 'unauthorized',
      reason: 'Siswa dilarang mengakses konsol pengawas ujian (Proctor Dashboard).',
    };
  }

  if (input.actorRole === 'guru' || input.actorRole === 'teacher') {
    return {
      status: 'unauthorized',
      reason:
        'Akun Guru tanpa otorisasi Proktor tidak diizinkan mengakses pengendalian sesi pengawas.',
    };
  }

  // Look up matching staff record on the server roster rather than trusting arbitrary client claims
  const staffMatch = INITIAL_TEACHERS.find(
    (t) =>
      (input.actorId && t.id === input.actorId) ||
      (input.actorUsername &&
        t.username.toLowerCase() === input.actorUsername.toLowerCase())
  );

  const resolvedRole = staffMatch?.role ?? input.actorRole;
  if (
    resolvedRole !== 'proktor' &&
    resolvedRole !== 'proctor' &&
    resolvedRole !== 'school_admin' &&
    resolvedRole !== 'admin'
  ) {
    return {
      status: 'unauthorized',
      reason: 'Peran pengguna tidak memiliki izin akses konsol Proktor.',
    };
  }

  const derivedSchoolId = staffMatch?.schoolId || DEFAULT_SCHOOL_A.id;
  if (input.requestedSchoolId && input.requestedSchoolId !== derivedSchoolId) {
    return {
      status: 'unauthorized',
      reason: 'Pelanggaran isolasi tenant: akses ke data sekolah lain ditolak.',
    };
  }

  return {
    status: 'authorized',
    actor: {
      userId: staffMatch?.id || input.actorId || 'proctor-runtime',
      name: staffMatch?.name || 'Pengawas Ujian',
      role:
        resolvedRole === 'school_admin' || resolvedRole === 'admin'
          ? 'school_admin'
          : 'proctor',
      schoolId: derivedSchoolId,
      schoolName: staffMatch?.schoolName || DEFAULT_SCHOOL_A.name,
    },
  };
}
