'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  LayoutDashboard,
  LogOut,
  MonitorCheck,
  ShieldAlert,
} from 'lucide-react';
import { getAuthSession, logout } from '@/lib/auth';
import type { TeacherUser } from '@/lib/types';
import { DashboardLayout, type BreadcrumbItem, type WorkspaceNavItem } from '@/components/ui';

const PROCTOR_NAV_ITEMS: WorkspaceNavItem[] = [
  { href: '/proctor', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/proctor/sessions', label: 'Exam Sessions', icon: MonitorCheck },
];

export interface ProctorWorkspaceLayoutProps {
  activePath: string;
  breadcrumbs?: BreadcrumbItem[];
  children: (actor: TeacherUser) => React.ReactNode;
}

export function ProctorWorkspaceLayout({
  activePath,
  breadcrumbs,
  children,
}: ProctorWorkspaceLayoutProps) {
  const router = useRouter();
  const [authState, setAuthState] = useState<
    | { status: 'loading' }
    | { status: 'unauthorized'; reason: string; currentName?: string }
    | { status: 'authorized'; user: TeacherUser }
  >({ status: 'loading' });

  useEffect(() => {
    const session = getAuthSession();
    if (!session) {
      router.replace('/login?role=proctor');
      return;
    }

    const role = session.user.role;
    if (role === 'murid') {
      setAuthState({
        status: 'unauthorized',
        reason: 'Akun Siswa tidak diizinkan mengakses Konsol Pengawas Ujian (Proktor).',
        currentName: session.user.name,
      });
      return;
    }

    if (role === 'guru') {
      setAuthState({
        status: 'unauthorized',
        reason:
          'Akun Guru Mata Pelajaran tanpa penugasan Proktor tidak memiliki hak akses pengawasan ruang ujian.',
        currentName: session.user.name,
      });
      return;
    }

    if (role !== 'proktor' && role !== 'school_admin' && role !== 'admin') {
      setAuthState({
        status: 'unauthorized',
        reason: 'Peran pengguna tidak memiliki hak akses konsol pengawas.',
      });
      return;
    }

    setAuthState({
      status: 'authorized',
      user: session.user as TeacherUser,
    });
  }, [router]);

  const handleLogout = () => {
    logout();
    router.push('/login?role=proctor');
  };

  if (authState.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          Memverifikasi Otorisasi Proktor...
        </div>
      </div>
    );
  }

  if (authState.status === 'unauthorized') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 text-slate-900">
        <main
          role="alert"
          className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-7 shadow-sm sm:p-9"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-rose-600">
            403 · Proctor Authorization Required
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
            Akses Konsol Pengawas Ditolak
          </h1>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
            {authState.reason}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-800"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar &amp; Masuk sebagai Proktor</span>
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Beranda</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { user } = authState;

  return (
    <DashboardLayout
      workspaceLabel="Proctor Console"
      workspaceTitle="Pengawasan Sesi Ujian"
      schoolOrOrgName={user.schoolName || 'SMP Negeri 1 Nusantara'}
      activePath={activePath}
      navItems={PROCTOR_NAV_ITEMS}
      breadcrumbs={breadcrumbs}
      userDisplayName={user.name}
      userSubtext={`${user.role === 'proktor' ? 'Proktor' : 'Admin Sekolah'} · ${user.schoolCode || 'SMPN1-BDG'}`}
      statusPill={
        <span className="hidden items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-sky-800 sm:inline-flex">
          <Activity className="h-3 w-3 text-sky-600" />
          <span>No Answer-Key Access</span>
        </span>
      }
      onLogout={handleLogout}
      footerTitle="Batas Wewenang Proktor"
      footerDescription="Proktor hanya memantau sesi, kehadiran, pelanggaran, dan sinkronisasi—tanpa akses ke kunci jawaban, pengubahan nilai, atau sekolah lain."
    >
      {children(user)}
    </DashboardLayout>
  );
}
