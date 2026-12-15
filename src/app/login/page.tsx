import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AuthPortalCard, type PortalRoleTab } from '@/components/auth/AuthPortalCard';

interface LoginPageProps {
  searchParams: Promise<{ role?: string }>;
}

function parseRoleTab(raw?: string): PortalRoleTab {
  if (raw === 'teacher' || raw === 'proctor' || raw === 'school_admin' || raw === 'student') {
    return raw;
  }
  return 'student';
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const initialTab = parseRoleTab(params?.role);

  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 p-4 text-slate-900 sm:p-8">
      <header className="mx-auto flex w-full max-w-lg items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white">
            RA
          </div>
          <span className="text-sm font-black tracking-tight text-slate-950">
            RA-CBT <span className="text-sky-600">School</span>
          </span>
        </div>
        <Link
          href="/"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Beranda</span>
        </Link>
      </header>

      <main className="mx-auto my-6 w-full max-w-lg">
        <AuthPortalCard initialTab={initialTab} />
      </main>

      <footer className="text-center text-xs text-slate-400">
        © {new Date().getFullYear()} RA-CBT School · Multi-Tenant Assessment Platform
      </footer>
    </div>
  );
}
