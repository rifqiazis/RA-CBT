'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { tryGetSupabasePublicEnv } from '@/lib/supabase/env';
import { sanitizePlatformRedirectPath } from '@/lib/supabase/proxy';
import { authenticatePlatformAdminWithPassword } from '@/lib/platform/auth';

export interface PlatformLoginActionResult {
  error?: string;
}

export async function loginPlatformAdminAction(
  formData: FormData
): Promise<PlatformLoginActionResult> {
  const envResult = tryGetSupabasePublicEnv();
  if (!envResult.ok) {
    return {
      error: envResult.reason,
    };
  }

  const email = String(formData.get('email') ?? '');
  const password = String(formData.get('password') ?? '');
  const nextRaw = formData.get('next');
  const nextPath = sanitizePlatformRedirectPath(
    typeof nextRaw === 'string' ? nextRaw : '/platform'
  );

  const supabase = await createClient();
  const result = await authenticatePlatformAdminWithPassword(supabase, {
    email,
    password,
  });

  if (result.status === 'invalid_credentials' || result.status === 'error') {
    return {
      error: result.message,
    };
  }

  if (result.status === 'unauthorized') {
    redirect('/platform/unauthorized');
  }

  redirect(nextPath);
}

export async function logoutPlatformAdminAction(): Promise<void> {
  const envResult = tryGetSupabasePublicEnv();
  if (envResult.ok) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }

  redirect('/platform/login');
}
