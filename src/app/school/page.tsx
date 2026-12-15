'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  CreditCard,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  MonitorCheck,
  Plus,
  Settings,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { getAuthSession, getStoredStudents, getStoredTeachers, logout } from '@/lib/auth';
import { INITIAL_EXAMS } from '@/lib/store';
import type { Exam, StudentUser, TeacherUser } from '@/lib/types';
import {
  DashboardLayout,
  DataTable,
  type DataTableColumn,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
  ToastNotification,
  type WorkspaceNavItem,
} from '@/components/ui';

interface AcademicYearItem {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
}

interface SchoolClassItem {
  id: string;
  name: string;
  gradeLevel: number;
  homeroomTeacher: string;
}

interface SubjectItem {
  id: string;
  code: string;
  name: string;
}

const INITIAL_YEARS: AcademicYearItem[] = [
  {
    id: 'ay-2026',
    name: '2026/2027 Ganjil–Genap',
    startsOn: '2026-07-13',
    endsOn: '2027-06-25',
    isActive: true,
  },
  {
    id: 'ay-2025',
    name: '2025/2026 (Arsip)',
    startsOn: '2025-07-14',
    endsOn: '2026-06-26',
    isActive: false,
  },
];

const INITIAL_CLASSES: SchoolClassItem[] = [
  { id: 'cls-7a', name: 'VII-A', gradeLevel: 7, homeroomTeacher: 'Siti Rahmawati, S.Pd' },
  { id: 'cls-8a', name: 'VIII-A', gradeLevel: 8, homeroomTeacher: 'Dra. Nurul Hidayah, M.Pd' },
  { id: 'cls-8b', name: 'VIII-B', gradeLevel: 8, homeroomTeacher: 'Ahmad Syaifullah, S.Kom' },
  { id: 'cls-9a', name: 'IX-A', gradeLevel: 9, homeroomTeacher: 'Drs. Hendra Kusuma, M.M' },
];

const INITIAL_SUBJECTS: SubjectItem[] = [
  { id: 'sub-mat', code: 'MAT', name: 'Matematika & Literasi Numerasi' },
  { id: 'sub-inf', code: 'INF', name: 'Informatika & Berpikir Komputasional' },
  { id: 'sub-ipa', code: 'IPA', name: 'Ilmu Pengetahuan Alam (IPA)' },
  { id: 'sub-bin', code: 'BIN', name: 'Bahasa Indonesia' },
];

const SCHOOL_NAV: WorkspaceNavItem[] = [
  { href: '/school', label: 'School Overview', icon: LayoutDashboard, exact: true },
  { href: '/teacher/teachers', label: 'Guru & Proktor', icon: GraduationCap },
  { href: '/teacher/students', label: 'Roster Siswa', icon: Users },
  { href: '/teacher/packages', label: 'Paket Ujian', icon: Layers },
  { href: '/proctor', label: 'Konsol Proktor', icon: MonitorCheck },
];

export default function SchoolAdminDashboardPage() {
  const router = useRouter();
  const [authState, setAuthState] = useState<
    | { status: 'loading' }
    | { status: 'unauthorized'; reason: string }
    | { status: 'authorized'; admin: TeacherUser }
  >({ status: 'loading' });

  const [activeSection, setActiveSection] = useState<
    'academic' | 'classes' | 'subjects' | 'subscription' | 'settings'
  >('academic');

  const [students, setStudents] = useState<StudentUser[]>([]);
  const [staff, setStaff] = useState<TeacherUser[]>([]);
  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);

  const [years, setYears] = useState<AcademicYearItem[]>(INITIAL_YEARS);
  const [classes, setClasses] = useState<SchoolClassItem[]>(INITIAL_CLASSES);
  const [subjects, setSubjects] = useState<SubjectItem[]>(INITIAL_SUBJECTS);

  const [schoolTimezone, setSchoolTimezone] = useState('Asia/Jakarta');
  const [defaultKkm, setDefaultKkm] = useState(75);
  const [toast, setToast] = useState<string | null>(null);

  // Add class modal
  const [addClassOpen, setAddClassOpen] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newGradeLevel, setNewGradeLevel] = useState(8);
  const [newHomeroom, setNewHomeroom] = useState('');

  // Add subject modal
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');

  useEffect(() => {
    const session = getAuthSession();
    if (!session) {
      router.replace('/login?role=school_admin');
      return;
    }

    const role = session.user.role;
    if (role !== 'school_admin' && role !== 'admin') {
      setAuthState({
        status: 'unauthorized',
        reason:
          'Konsol Administrator Sekolah hanya dapat diakses oleh akun Kepala Sekolah / Admin Sekolah (school_admin).',
      });
      return;
    }

    const adminUser = session.user as TeacherUser;
    const schoolId = adminUser.schoolId;

    setStudents(
      getStoredStudents().filter((s) => !schoolId || s.schoolId === schoolId)
    );
    setStaff(
      getStoredTeachers().filter((t) => !schoolId || t.schoolId === schoolId)
    );

    const savedExams = localStorage.getItem('cbt_all_exam_packages');
    if (savedExams) {
      try {
        const parsed = JSON.parse(savedExams);
        if (Array.isArray(parsed) && parsed.length > 0) setExams(parsed);
      } catch {}
    }

    setAuthState({ status: 'authorized', admin: adminUser });
  }, [router]);

  const handleLogout = () => {
    logout();
    router.push('/login?role=school_admin');
  };

  if (authState.status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-xs font-bold text-slate-600 shadow-sm">
          Memverifikasi Akses Administrator Sekolah...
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
            403 · School Admin Access Required
          </p>
          <h1 className="mt-1 text-2xl font-black text-slate-950">
            Akses Admin Sekolah Ditolak
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {authState.reason}
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Keluar &amp; Ganti Akun</span>
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Beranda</span>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const { admin } = authState;

  const classColumns: Array<DataTableColumn<SchoolClassItem>> = [
    {
      key: 'name',
      header: 'Rombongan Belajar',
      render: (c) => <span className="font-extrabold text-slate-900">{c.name}</span>,
    },
    {
      key: 'grade',
      header: 'Tingkat (7–12)',
      render: (c) => <span>Kelas {c.gradeLevel}</span>,
    },
    {
      key: 'homeroom',
      header: 'Wali Kelas',
      render: (c) => <span>{c.homeroomTeacher}</span>,
    },
    {
      key: 'studentsCount',
      header: 'Siswa Terdaftar',
      align: 'right',
      render: (c) => (
        <span className="font-bold text-slate-800">
          {students.filter((s) => s.className === c.name).length} Siswa
        </span>
      ),
    },
  ];

  return (
    <DashboardLayout
      workspaceLabel="School Admin"
      workspaceTitle="Manajemen Operasional Sekolah"
      schoolOrOrgName={admin.schoolName || 'SMP Negeri 1 Nusantara'}
      activePath="/school"
      navItems={SCHOOL_NAV}
      breadcrumbs={[{ label: 'School Admin' }, { label: admin.schoolCode || 'SMPN1-BDG' }]}
      userDisplayName={admin.name}
      userSubtext={`Admin Sekolah · ${admin.schoolCode || 'SMPN1-BDG'}`}
      onLogout={handleLogout}
      footerTitle="Isolasi Tenant Sekolah"
      footerDescription="Seluruh data tahun ajaran, rombel, guru, proktor, dan siswa terisolasi khusus untuk sekolah Anda."
    >
      <PageHeader
        eyebrow={`Tenant: ${admin.schoolCode || 'SMPN1-BDG'}`}
        title={admin.schoolName || 'SMP Negeri 1 Nusantara'}
        description="Kelola tahun ajaran aktif, rombongan belajar, mata pelajaran, staf pengajar/proktor, kuota siswa, dan langganan sekolah."
        badges={<StatusBadge status="active" dot />}
        actions={
          <>
            <Link
              href="/teacher/students"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <Users className="h-3.5 w-3.5 text-sky-600" />
              <span>Kelola Siswa</span>
            </Link>
            <Link
              href="/teacher/teachers"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-slate-800"
            >
              <GraduationCap className="h-3.5 w-3.5" />
              <span>Kelola Guru &amp; Proktor</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </>
        }
      />

      {toast && (
        <div className="mb-5">
          <ToastNotification message={toast} onDismiss={() => setToast(null)} />
        </div>
      )}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Siswa Aktif Terdaftar"
          value={students.length}
          description="Kuota lisensi: 1.000 siswa"
          icon={Users}
          tone="sky"
          href="/teacher/students"
        />
        <StatCard
          label="Staf Guru & Proktor"
          value={staff.length}
          description="Kuota lisensi: 75 staf"
          icon={GraduationCap}
          href="/teacher/teachers"
        />
        <StatCard
          label="Rombongan Belajar"
          value={classes.length}
          description={`Tahun ajaran ${years.find((y) => y.isActive)?.name ?? ''}`}
          icon={Building2}
          tone="emerald"
        />
        <StatCard
          label="Paket Asesmen Sekolah"
          value={exams.length}
          description={`${subjects.length} mata pelajaran aktif`}
          icon={BookOpen}
          href="/teacher/packages"
        />
      </section>

      {/* Section Tabs */}
      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            { id: 'academic', label: 'Tahun Ajaran', icon: Calendar },
            { id: 'classes', label: 'Kelas (Rombel)', icon: Building2 },
            { id: 'subjects', label: 'Mata Pelajaran', icon: BookOpen },
            { id: 'subscription', label: 'Langganan & Kuota', icon: CreditCard },
            { id: 'settings', label: 'Pengaturan Sekolah', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                active
                  ? 'bg-slate-950 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {activeSection === 'academic' && (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-black text-slate-950">
              Manajemen Tahun Ajaran (public.academic_years)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tentukan periode akademik aktif yang menjadi acuan pendaftaran kelas dan jadwal ujian.
            </p>
            <div className="mt-4 space-y-3">
              {years.map((yr) => (
                <div
                  key={yr.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                >
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{yr.name}</p>
                    <p className="mt-0.5 text-slate-500">
                      Periode: {yr.startsOn} s.d. {yr.endsOn}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={yr.isActive ? 'Tahun Aktif' : 'Arsip'}
                      tone={yr.isActive ? 'success' : 'neutral'}
                    />
                    {!yr.isActive && (
                      <button
                        type="button"
                        onClick={() => {
                          setYears((prev) =>
                            prev.map((item) => ({
                              ...item,
                              isActive: item.id === yr.id,
                            }))
                          );
                          setToast(`Tahun ajaran ${yr.name} ditetapkan sebagai periode aktif.`);
                        }}
                        className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-100"
                      >
                        Aktifkan
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSection === 'classes' && (
          <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-950">
                  Daftar Kelas / Rombongan Belajar
                </h2>
                <p className="text-xs text-slate-500">
                  Mendukung jenjang SMP (7–9) dan SMA/SMK (10–12) dalam satu skema terpadu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddClassOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Kelas</span>
              </button>
            </div>

            <DataTable
              caption="Daftar kelas sekolah"
              columns={classColumns}
              rows={classes}
              rowKey={(c) => c.id}
            />
          </section>
        )}

        {activeSection === 'subjects' && (
          <section className="space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-950">
                  Katalog Mata Pelajaran Sekolah
                </h2>
                <p className="text-xs text-slate-500">
                  Digunakan untuk pengelompokan bank soal, paket asesmen, dan Rapor Pintar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddSubjectOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Mapel</span>
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {subjects.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs"
                >
                  <div>
                    <span className="rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {sub.code}
                    </span>
                    <p className="mt-1.5 font-extrabold text-slate-900">{sub.name}</p>
                  </div>
                  <StatusBadge status="active" />
                </div>
              ))}
            </div>
          </section>
        )}

        {activeSection === 'subscription' && (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-950">
                  Informasi Lisensi &amp; Langganan Sekolah
                </h2>
                <p className="text-xs text-slate-500">
                  Ringkasan paket aktif dan pemakaian kuota tenant Anda (tanpa akses lintas sekolah).
                </p>
              </div>
              <StatusBadge status="active" dot />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="text-[10px] font-bold uppercase text-slate-400">Paket Lisensi</p>
                <p className="mt-1 text-base font-black text-slate-950">RA-CBT Pro School</p>
                <p className="mt-0.5 text-slate-500">Siklus Tahunan · Aktif</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="text-[10px] font-bold uppercase text-slate-400">Pemakaian Siswa</p>
                <p className="mt-1 text-base font-black text-slate-950">
                  {students.length} / 1.000
                </p>
                <p className="mt-0.5 text-slate-500">Termasuk dukungan ujian Offline PWA</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <p className="text-[10px] font-bold uppercase text-slate-400">Pemakaian Staf</p>
                <p className="mt-1 text-base font-black text-slate-950">
                  {staff.length} / 75
                </p>
                <p className="mt-0.5 text-slate-500">Guru, Proktor &amp; Admin Sekolah</p>
              </div>
            </div>
          </section>
        )}

        {activeSection === 'settings' && (
          <section className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-black text-slate-950">
              Pengaturan Sekolah &amp; Kebijakan Asesmen
            </h2>
            <div className="mt-4 grid max-w-xl gap-4 text-xs sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Zona Waktu Resmi Sekolah
                </label>
                <select
                  value={schoolTimezone}
                  onChange={(e) => setSchoolTimezone(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold"
                >
                  <option value="Asia/Jakarta">WIB (Asia/Jakarta)</option>
                  <option value="Asia/Makassar">WITA (Asia/Makassar)</option>
                  <option value="Asia/Jayapura">WIT (Asia/Jayapura)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700">
                  Standar KKM Default
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={defaultKkm}
                  onChange={(e) =>
                    setDefaultKkm(Number.parseInt(e.target.value, 10) || 75)
                  }
                  className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast('Pengaturan operasional sekolah berhasil disimpan.')}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white"
            >
              Simpan Pengaturan
            </button>
          </section>
        )}
      </div>

      {/* Add Class Modal */}
      <Modal
        open={addClassOpen}
        onClose={() => setAddClassOpen(false)}
        title="Tambah Rombongan Belajar Baru"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newClassName.trim()) return;
            setClasses((prev) => [
              ...prev,
              {
                id: `cls-${Date.now()}`,
                name: newClassName.trim().toUpperCase(),
                gradeLevel: newGradeLevel,
                homeroomTeacher: newHomeroom.trim() || 'Belum ditentukan',
              },
            ]);
            setNewClassName('');
            setNewHomeroom('');
            setAddClassOpen(false);
            setToast('Kelas baru berhasil ditambahkan.');
          }}
          className="space-y-3.5 text-xs"
        >
          <div>
            <label className="mb-1 block font-bold text-slate-700">Nama Kelas</label>
            <input
              type="text"
              required
              value={newClassName}
              onChange={(e) => setNewClassName(e.target.value)}
              placeholder="Contoh: VIII-C atau X-MIPA-1"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Tingkat Kelas (7–12)</label>
            <select
              value={newGradeLevel}
              onChange={(e) => setNewGradeLevel(Number(e.target.value))}
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold"
            >
              {[7, 8, 9, 10, 11, 12].map((g) => (
                <option key={g} value={g}>
                  Kelas {g}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Wali Kelas</label>
            <input
              type="text"
              value={newHomeroom}
              onChange={(e) => setNewHomeroom(e.target.value)}
              placeholder="Nama guru wali kelas"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddClassOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-slate-950 px-4 py-2 font-bold text-white"
            >
              Simpan Kelas
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Subject Modal */}
      <Modal
        open={addSubjectOpen}
        onClose={() => setAddSubjectOpen(false)}
        title="Tambah Mata Pelajaran Baru"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newSubCode.trim() || !newSubName.trim()) return;
            setSubjects((prev) => [
              ...prev,
              {
                id: `sub-${Date.now()}`,
                code: newSubCode.trim().toUpperCase(),
                name: newSubName.trim(),
              },
            ]);
            setNewSubCode('');
            setNewSubName('');
            setAddSubjectOpen(false);
            setToast('Mata pelajaran baru berhasil ditambahkan.');
          }}
          className="space-y-3.5 text-xs"
        >
          <div>
            <label className="mb-1 block font-bold text-slate-700">Kode Mapel</label>
            <input
              type="text"
              required
              value={newSubCode}
              onChange={(e) => setNewSubCode(e.target.value)}
              placeholder="Contoh: FIS"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono uppercase"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-700">Nama Mata Pelajaran</label>
            <input
              type="text"
              required
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Contoh: Fisika"
              className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddSubjectOpen(false)}
              className="min-h-[40px] rounded-xl border border-slate-200 px-4 py-2 font-bold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-slate-950 px-4 py-2 font-bold text-white"
            >
              Simpan Mapel
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
