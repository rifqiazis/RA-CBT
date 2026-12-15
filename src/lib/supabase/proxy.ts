import { createServerClient } from '@supabase/ssr';
import { type NextRequest, NextResponse } from 'next/server';
import { tryGetSupabasePublicEnv } from './env';

export type PlatformAdminLookupState =
  | 'not_checked'
  | 'is_admin'
  | 'not_admin'
  | 'lookup_error';

export type PlatformRouteDecision =
  | { action: 'allow' }
  | { action: 'redirect'; destination: string };

/**
 * Validates post-login redirect targets to prevent open-redirect attacks
 * and redirect loops back into auth screens.
 */
export function sanitizePlatformRedirectPath(candidate?: string | null): string {
  if (!candidate || typeof candidate !== 'string') {
    return '/platform';
  }

  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/platform') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/platform';
  }

  try {
    const base = new URL('http://localhost');
    const parsed = new URL(trimmed, base);
    if (parsed.origin !== base.origin) {
      return '/platform';
    }

    const isPlatformPath =
      parsed.pathname === '/platform' || parsed.pathname.startsWith('/platform/');
    if (!isPlatformPath) {
      return '/platform';
    }

    if (
      parsed.pathname === '/platform/login' ||
      parsed.pathname.startsWith('/platform/login/') ||
      parsed.pathname === '/platform/unauthorized' ||
      parsed.pathname.startsWith('/platform/unauthorized/')
    ) {
      return '/platform';
    }

    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return '/platform';
  }
}

export function isPlatformPath(pathname: string): boolean {
  return pathname === '/platform' || pathname.startsWith('/platform/');
}

export function evaluatePlatformRouteAccess(params: {
  pathname: string;
  search: string;
  userId: string | null;
  platformAdminLookup: PlatformAdminLookupState;
}): PlatformRouteDecision {
  const { pathname, search, userId, platformAdminLookup } = params;

  if (!isPlatformPath(pathname)) {
    return { action: 'allow' };
  }

  const isLoginRoute =
    pathname === '/platform/login' || pathname.startsWith('/platform/login/');
  const isUnauthorizedRoute =
    pathname === '/platform/unauthorized' ||
    pathname.startsWith('/platform/unauthorized/');

  if (isLoginRoute) {
    if (userId && platformAdminLookup === 'is_admin') {
      const nextParam = new URLSearchParams(search).get('next');
      return {
        action: 'redirect',
        destination: sanitizePlatformRedirectPath(nextParam),
      };
    }
    return { action: 'allow' };
  }

  if (isUnauthorizedRoute) {
    if (!userId) {
      return { action: 'redirect', destination: '/platform/login' };
    }
    if (platformAdminLookup === 'is_admin') {
      return { action: 'redirect', destination: '/platform' };
    }
    return { action: 'allow' };
  }

  if (!userId) {
    const safeTarget = sanitizePlatformRedirectPath(`${pathname}${search}`);
    const loginPath =
      safeTarget === '/platform'
        ? '/platform/login'
        : `/platform/login?next=${encodeURIComponent(safeTarget)}`;
    return { action: 'redirect', destination: loginPath };
  }

  if (platformAdminLookup === 'not_admin') {
    return { action: 'redirect', destination: '/platform/unauthorized' };
  }

  return { action: 'allow' };
}

function copyCookies(source: NextResponse, target: NextResponse): NextResponse {
  source.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie);
  });
  return target;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const envResult = tryGetSupabasePublicEnv();
  if (!envResult.ok) {
    // Preserve existing CBT routes when Supabase is not configured locally;
    // /platform Server Components render an explicit configuration notice.
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(envResult.url, envResult.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
      },
    },
  });

  // Cryptographically verify JWT signature & claims and refresh expired tokens.
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const claims = !claimsError ? claimsData?.claims ?? null : null;
  const userId = typeof claims?.sub === 'string' && claims.sub.length > 0 ? claims.sub : null;

  const { pathname, search } = request.nextUrl;
  if (!isPlatformPath(pathname)) {
    return supabaseResponse;
  }

  let platformAdminLookup: PlatformAdminLookupState = 'not_checked';
  if (userId) {
    const { data: adminRecord, error: adminError } = await supabase
      .from('platform_admins')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (adminError) {
      platformAdminLookup = 'lookup_error';
    } else if (adminRecord?.user_id === userId) {
      platformAdminLookup = 'is_admin';
    } else {
      platformAdminLookup = 'not_admin';
    }
  }

  const decision = evaluatePlatformRouteAccess({
    pathname,
    search,
    userId,
    platformAdminLookup,
  });

  if (decision.action === 'redirect') {
    const redirectUrl = new URL(decision.destination, request.url);
    const redirectResponse = NextResponse.redirect(redirectUrl);
    return copyCookies(supabaseResponse, redirectResponse);
  }

  return supabaseResponse;
}
