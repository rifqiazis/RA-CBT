'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  getAuthSession,
  getRoleDestinationPath,
  loginStaffWithRoleAsync,
  loginStudentAsync,
} from '@/lib/auth';
import type { StaffRole } from '@/lib/types';
import { fetchFromCloudDatabase } from '@/lib/cloudDb';

export type PortalRoleTab = 'student' | 'teacher' | 'proctor' | 'school_admin';

const ROLE_TABS: Array<{
  id: PortalRoleTab;
  label: string;
  shortLabel: string;
  icon: typeof Users;
  description: string;
  allowedStaffRoles?: StaffRole[];
}> = [
  {
    id: 'student',
    label: 'Siswa',
    shortLabel: 'Siswa',
    icon: Users,
    description: 'Masuk dengan NISN & PIN untuk mengerjakan ujian online maupun offline.',
  },
  {
    id: 'teacher',
    label: 'Guru',
    shortLabel: 'Guru',
    icon: GraduationCap,
    description: 'Kelola bank soal bergambar, jadwal asesmen, dan analisis psikometrik.',
    allowedStaffRoles: ['guru', 'admin', 'school_admin'],
  },
  {
    id: 'proctor',
    label: 'Proktor',
    shortLabel: 'Proktor',
    icon: ShieldCheck,
    description: 'Awasi sesi ujian aktif, kehadiran peserta, pelanggaran, dan sinkronisasi.',
    allowedStaffRoles: ['proktor', 'school_admin', 'admin'],
  },
  {
    id: 'school_admin',
    label: 'Admin Sekolah',
    shortLabel: 'Sekolah',
    icon: Building2,
    description: 'Kelola tahun ajaran, kelas, staf, kuota siswa, dan pengaturan sekolah.',
    allowedStaffRoles: ['school_admin', 'admin'],
  },
];

export function AuthPortalCard({
  initialTab = 'student',
}: {
  initialTab?: PortalRoleTab;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PortalRoleTab>(initialTab);

  // Student fields (no hardcoded values)
  const [schoolCodeHint, setSchoolCodeHint] = useState('');
  const [nisn, setNisn] = useState('');
  const [pin, setPin] = useState('');

  // Staff fields (Teacher / Proctor / School Admin)
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showSecret, setShowSecret] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const session = getAuthSession();
    if (session) {
      router.push(getRoleDestinationPath(session.user.role));
      return;
    }
    fetchFromCloudDatabase().catch(() => {});
  }, [router]);

  const currentTabConfig =
    ROLE_TABS.find((t) => t.id === activeTab) ?? ROLE_TABS[0];

  const handleStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!nisn.trim() || !pin.trim()) {
      setErrorMsg('Mohon lengkapi NISN dan PIN akun siswa Anda.');
      return;
    }

    setLoading(true);
    const result = await loginStudentAsync(nisn, pin);
    if (result.success) {
      setSuccessMsg(result.message);
      router.push('/student');
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  const handleStaffLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg('Masukkan Username/NIP dan kata sandi akun Anda.');
      return;
    }

    setLoading(true);
    const allowedRoles = currentTabConfig.allowedStaffRoles ?? ['guru'];
    const result = await loginStaffWithRoleAsync(identifier, password, allowedRoles);

    if (result.success) {
      setSuccessMsg(result.message);
      const target =
        activeTab === 'proctor'
          ? '/proctor'
          : activeTab === 'school_admin'
            ? '/school'
            : result.redirectTo || '/teacher';
      router.push(target);
    } else {
      setErrorMsg(result.message);
      setLoading(false);
    }
  };

  return (
    <div className="w-full rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xl shadow-slate-900/5 sm:p-7">
      <div className="mb-5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-sky-700">
          Portal Akses Terpadu
        </p>
        <h2 className="mt-1 text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
          Masuk ke RA-CBT School
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {currentTabConfig.description}
        </p>
      </div>

      {/* Role Switcher */}
      <div
        role="tablist"
        aria-label="Pilih peran pengguna"
        className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5 sm:grid-cols-4"
      >
        {ROLE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold transition ${
                isSelected
                  ? 'bg-white text-slate-950 shadow-sm ring-1 ring-slate-200/80'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 ${
                  isSelected ? 'text-sky-600' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'student' ? (
        <form onSubmit={handleStudentLogin} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="student-school-code"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              Kode Sekolah <span className="font-normal text-slate-400">(Opsional)</span>
            </label>
            <input
              id="student-school-code"
              type="text"
              value={schoolCodeHint}
              onChange={(e) => setSchoolCodeHint(e.target.value.toUpperCase())}
              placeholder="Contoh: SMPN1-BDG"
              autoComplete="organization"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-xs font-semibold uppercase text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="student-nisn"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              Nomor Induk Siswa Nasional (NISN)
            </label>
            <input
              id="student-nisn"
              type="text"
              inputMode="numeric"
              required
              value={nisn}
              onChange={(e) => setNisn(e.target.value)}
              placeholder="Masukkan 10 digit NISN"
              autoComplete="username"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="student-pin"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                PIN Siswa
              </label>
              <Link
                href="/forgot-password?role=student"
                className="text-[11px] font-bold text-sky-700 hover:text-sky-900"
              >
                Lupa PIN?
              </Link>
            </div>
            <div className="relative">
              <input
                id="student-pin"
                type={showSecret ? 'text' : 'password'}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN"
                autoComplete="current-password"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-11 font-mono text-sm tracking-widest text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memverifikasi Akun Siswa...</span>
              </>
            ) : (
              <>
                <span>Masuk ke Portal Siswa</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      ) : (
        <form onSubmit={handleStaffLogin} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="staff-identifier"
              className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600"
            >
              Username / NIP {currentTabConfig.label}
            </label>
            <input
              id="staff-identifier"
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={`Masukkan username atau NIP ${currentTabConfig.label.toLowerCase()}`}
              autoComplete="username"
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="staff-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
              >
                Kata Sandi
              </label>
              <Link
                href={`/forgot-password?role=${activeTab}`}
                className="text-[11px] font-bold text-sky-700 hover:text-sky-900"
              >
                Lupa kata sandi?
              </Link>
            </div>
            <div className="relative">
              <input
                id="staff-password"
                type={showSecret ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                autoComplete="current-password"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-3.5 pr-11 text-sm font-medium text-slate-900 outline-none transition focus:border-slate-900 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowSecret((v) => !v)}
                aria-label={showSecret ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
            >
              <AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-800"
            >
              <CheckCircle2 aria-hidden="true" className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Memverifikasi Akses...</span>
              </>
            ) : (
              <>
                <span>Masuk ke Konsol {currentTabConfig.label}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
        <span>Operator SaaS RA-CBT?</span>
        <Link
          href="/platform/login"
          className="font-bold text-slate-800 underline decoration-slate-300 underline-offset-4 hover:text-sky-700"
        >
          Buka Platform Super Admin →
        </Link>
      </div>
    </div>
  );
}
