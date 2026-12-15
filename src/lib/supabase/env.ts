export class SupabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseConfigurationError';
  }
}

export interface SupabasePublicEnv {
  url: string;
  publishableKey: string;
}

export type SupabaseEnvResult =
  | ({ ok: true } & SupabasePublicEnv)
  | { ok: false; reason: string };

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const json =
      typeof Buffer !== 'undefined'
        ? Buffer.from(padded, 'base64').toString('utf8')
        : atob(padded);
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * Prevents accidental exposure of Supabase secret / service_role credentials
 * through NEXT_PUBLIC_* environment variables.
 */
export function assertPublishableKeySafe(key: string): void {
  const trimmed = key.trim();
  if (trimmed.startsWith('sb_secret_')) {
    throw new SupabaseConfigurationError(
      'Keamanan: Kunci rahasia (sb_secret_*) terdeteksi pada variabel NEXT_PUBLIC. Gunakan hanya Publishable Key.'
    );
  }

  const parts = trimmed.split('.');
  if (parts.length === 3) {
    const payload = decodeBase64UrlJson(parts[1]);
    if (payload?.role === 'service_role') {
      throw new SupabaseConfigurationError(
        'Keamanan: Kunci service_role terdeteksi pada variabel NEXT_PUBLIC. Jangan pernah mengekspos service_role ke browser.'
      );
    }
  }
}

export function tryGetSupabasePublicEnv(
  env: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }
): SupabaseEnvResult {
  const rawUrl = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const rawKey = (
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();

  if (!rawUrl || !rawKey) {
    return {
      ok: false,
      reason:
        'Variabel NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum dikonfigurasi.',
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      ok: false,
      reason: 'Format NEXT_PUBLIC_SUPABASE_URL tidak valid (harus berupa URL HTTPS/HTTP yang sah).',
    };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return {
      ok: false,
      reason: 'NEXT_PUBLIC_SUPABASE_URL harus menggunakan protokol https:// atau http://.',
    };
  }

  try {
    assertPublishableKeySafe(rawKey);
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof Error
          ? error.message
          : 'Kunci Supabase yang diberikan tidak aman untuk penggunaan publik.',
    };
  }

  return {
    ok: true,
    url: rawUrl,
    publishableKey: rawKey,
  };
}

export function isSupabaseConfigured(
  env?: Record<string, string | undefined>
): boolean {
  return tryGetSupabasePublicEnv(env).ok;
}

export function getSupabasePublicEnv(
  env?: Record<string, string | undefined>
): SupabasePublicEnv {
  const result = tryGetSupabasePublicEnv(env);
  if (!result.ok) {
    throw new SupabaseConfigurationError(result.reason);
  }
  return {
    url: result.url,
    publishableKey: result.publishableKey,
  };
}
