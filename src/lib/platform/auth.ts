import type { SupabaseClient } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { sanitizePlatformRedirectPath } from '@/lib/supabase/proxy';

export interface PlatformAdminActor {
  userId: string;
  email: string | null;
  fullName: string | null;
  grantedAt: string;
}

export type PlatformVerificationResult =
  | {
      status: 'authorized';
      admin: PlatformAdminActor;
    }
  | {
      status: 'unauthenticated';
    }
  | {
      status: 'unauthorized';
      userId: string;
      email: string | null;
    }
  | {
      status: 'error';
      message: string;
    };

export type PlatformLoginResult =
  | {
      status: 'authorized';
      admin: PlatformAdminActor;
    }
  | {
      status: 'unauthorized';
      userId: string;
      email: string | null;
    }
  | {
      status: 'invalid_credentials';
      message: string;
    }
  | {
      status: 'error';
      message: string;
    };

export type PlatformPageContext =
  | {
      status: 'authorized';
      supabase: SupabaseClient;
      admin: PlatformAdminActor;
    }
  | {
      status: 'unconfigured';
      reason: string;
    }
  | {
      status: 'error';
      admin: null;
      message: string;
    };

/**
 * Verifies identity cryptographically on the server via `supabase.auth.getClaims()`
 * and checks explicit operator membership in `public.platform_admins`.
 * Never trusts client-provided roles, JWT user_metadata, or school_id claims.
 */
export async function verifyPlatformAdmin(
  supabase: Pick<SupabaseClient, 'auth' | 'from'>
): Promise<PlatformVerificationResult> {
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();

  if (claimsError || !claimsData?.claims) {
    return { status: 'unauthenticated' };
  }

  const rawSub = claimsData.claims.sub;
  if (typeof rawSub !== 'string' || rawSub.trim().length === 0) {
    return { status: 'unauthenticated' };
  }

  const userId = rawSub.trim();
  const email =
    typeof claimsData.claims.email === 'string' && claimsData.claims.email.trim().length > 0
      ? claimsData.claims.email.trim()
      : null;

  const { data: adminRecord, error: adminError } = await supabase
    .from('platform_admins')
    .select('user_id, created_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (adminError) {
    return {
      status: 'error',
      message:
        'Gagal memverifikasi tabel public.platform_admins. Pastikan migrasi SQL awal Supabase telah dijalankan dan RLS aktif.',
    };
  }

  if (!adminRecord || adminRecord.user_id !== userId) {
    return {
      status: 'unauthorized',
      userId,
      email,
    };
  }

  const { data: profileRecord } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', userId)
    .maybeSingle();

  const fullName =
    typeof profileRecord?.full_name === 'string' && profileRecord.full_name.trim().length > 0
      ? profileRecord.full_name.trim()
      : null;

  return {
    status: 'authorized',
    admin: {
      userId,
      email,
      fullName,
      grantedAt: String(adminRecord.created_at),
    },
  };
}

export async function authenticatePlatformAdminWithPassword(
  supabase: Pick<SupabaseClient, 'auth' | 'from'>,
  credentials: { email: string; password: string }
): Promise<PlatformLoginResult> {
  const normalizedEmail = credentials.email.trim().toLowerCase();
  const password = credentials.password;

  if (!normalizedEmail || !normalizedEmail.includes('@') || !password) {
    return {
      status: 'invalid_credentials',
      message: 'Masukkan alamat email dan kata sandi akun operator RA-CBT.',
    };
  }

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (signInError) {
    return {
      status: 'invalid_credentials',
      message: 'Email atau kata sandi tidak valid.',
    };
  }

  const verification = await verifyPlatformAdmin(supabase);

  if (verification.status === 'authorized') {
    return {
      status: 'authorized',
      admin: verification.admin,
    };
  }

  if (verification.status === 'unauthorized') {
    return {
      status: 'unauthorized',
      userId: verification.userId,
      email: verification.email,
    };
  }

  if (verification.status === 'error') {
    return {
      status: 'error',
      message: verification.message,
    };
  }

  return {
    status: 'error',
    message: 'Sesi autentikasi tidak dapat diverifikasi oleh server.',
  };
}

/**
 * Server Component guard for all protected `/platform` pages.
 * Redirects unauthenticated visitors to `/platform/login` and
 * authenticated non-admin users to `/platform/unauthorized`.
 */
export async function requirePlatformAdminPageContext(
  nextPath = '/platform'
): Promise<PlatformPageContext> {
  const envResult = tryGetSupabasePublicEnv();
  if (!envResult.ok) {
    return {
      status: 'unconfigured',
      reason: envResult.reason,
    };
  }

  const supabase = await createClient();
  const verification = await verifyPlatformAdmin(supabase);

  if (verification.status === 'unauthenticated') {
    const safeTarget = sanitizePlatformRedirectPath(nextPath);
    const loginUrl =
      safeTarget === '/platform'
        ? '/platform/login'
        : `/platform/login?next=${encodeURIComponent(safeTarget)}`;
    redirect(loginUrl);
  }

  if (verification.status === 'unauthorized') {
    redirect('/platform/unauthorized');
  }

  if (verification.status === 'error') {
    return {
      status: 'error',
      admin: null,
      message: verification.message,
    };
  }

  return {
    status: 'authorized',
    supabase,
    admin: verification.admin,
  };
}
