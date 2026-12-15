'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Cloud,
  Download,
  Edit3,
  Eye,
  EyeOff,
  GraduationCap,
  MonitorCheck,
  PlusCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type { StaffRole, TeacherUser } from '@/lib/types';
import { DEFAULT_SCHOOL_A, INITIAL_TEACHERS } from '@/lib/store';
import { getAuthSession, getStoredTeachers, saveStoredTeachers } from '@/lib/auth';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import { CloudSyncModal } from '@/components/CloudSyncModal';
import { TeacherWorkspaceShell } from '@/components/teacher/TeacherWorkspaceShell';
import {
  FilterDropdown,
  Modal,
  PageHeader,
  SearchInput,
  StatCard,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

const ROLE_LABELS: Record<StaffRole, string> = {
  guru: 'Guru Mapel',
  proktor: 'Proktor Ruang',
  school_admin: 'Admin Sekolah',
  admin: 'Admin CBT',
};

export default function TeacherRosterManagementPage() {
  const router = useRouter();

  const [teachers, setTeachers] = useState<TeacherUser[]>(INITIAL_TEACHERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [nip, setNip] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [subject, setSubject] = useState('');
  const [role, setRole] = useState<StaffRole>('guru');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const [showPasswords, setShowPasswords] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  const loadData = async () => {
    const local = getStoredTeachers();
    setTeachers(local);

    const cloudData = await fetchFromCloudDatabase();
    if (cloudData && cloudData.teachers && Array.isArray(cloudData.teachers)) {
      setTeachers(cloudData.teachers);
      saveStoredTeachers(cloudData.teachers);
    }
  };

  useEffect(() => {
    const session = getAuthSession();
    if (
      !session ||
      (session.user.role !== 'guru' &&
        session.user.role !== 'admin' &&
        session.user.role !== 'school_admin')
    ) {
      router.push('/');
      return;
    }

    loadData();
  }, [router]);

  const resetForm = () => {
    setEditingTeacherId(null);
    setNip('');
    setName('');
    setUsername('');
    setPassword('');
    setSubject('Matematika');
    setRole('guru');
    setIsActive(true);
    setFormError(null);
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (t: TeacherUser) => {
    setEditingTeacherId(t.id);
    setNip(t.nip || '');
    setName(t.name);
    setUsername(t.username);
    setPassword(t.password || 'password123');
    setSubject(t.subject || 'Umum');
    setRole(t.role);
    setIsActive(t.isActive !== false);
    setFormError(null);
    setIsFormModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanUsername = username.trim().toLowerCase();
    const cleanNip = nip.trim();

    if (!cleanUsername) {
      setFormError('Username wajib diisi.');
      return;
    }

    if (!name.trim()) {
      setFormError('Nama lengkap staf wajib diisi.');
      return;
    }

    const isDuplicate = teachers.some(
      (t) =>
        t.id !== editingTeacherId &&
        (t.username.toLowerCase() === cleanUsername ||
          (cleanNip && t.nip && t.nip === cleanNip))
    );

    if (isDuplicate) {
      setFormError('Username atau NIP sudah digunakan oleh akun staf lain.');
      return;
    }

    let updatedTeachers: TeacherUser[];

    if (editingTeacherId) {
      updatedTeachers = teachers.map((t) =>
        t.id === editingTeacherId
          ? {
              ...t,
              nip: cleanNip,
              name: name.trim(),
              username: cleanUsername,
              password: password.trim() || t.password || 'password123',
              subject: subject.trim() || 'Umum',
              role,
              isActive,
            }
          : t
      );
    } else {
      const newTeacher: TeacherUser = {
        id: `tch-${Date.now()}`,
        schoolId: DEFAULT_SCHOOL_A.id,
        schoolName: DEFAULT_SCHOOL_A.name,
        nip: cleanNip || `${Date.now()}`,
        name: name.trim(),
        username: cleanUsername,
        password: password.trim() || 'password123',
        subject: subject.trim() || 'Umum',
        role,
        isActive,
        createdAt: new Date().toISOString(),
      };
      updatedTeachers = [...teachers, newTeacher];
    }

    setTeachers(updatedTeachers);
    saveStoredTeachers(updatedTeachers);
    setIsFormModalOpen(false);
    resetForm();

    pushToCloudDatabase().then((res) => {
      if (res.success) {
        showToast('Data staf & pengajar berhasil disimpan & disinkronkan!');
      }
    });
  };

  const handleDeleteTeacher = (id: string, teacherName: string) => {
    if (teachers.length <= 1) {
      alert('Tidak dapat menghapus. Sistem harus memiliki minimal 1 akun staf.');
      return;
    }

    if (confirm(`Yakin ingin menghapus akun '${teacherName}'?`)) {
      const updated = teachers.filter((t) => t.id !== id);
      setTeachers(updated);
      saveStoredTeachers(updated);
      pushToCloudDatabase().then(() => {
        showToast(`Akun ${teacherName} berhasil dihapus.`);
      });
    }
  };

  const handleToggleStatus = (id: string) => {
    const updated = teachers.map((t) =>
      t.id === id ? { ...t, isActive: t.isActive === false } : t
    );
    setTeachers(updated);
    saveStoredTeachers(updated);
    pushToCloudDatabase().then(() => {
      showToast('Status akun staf berhasil diperbarui.');
    });
  };

  const handleExportCSV = () => {
    const headers = ['No', 'NIP', 'Nama Lengkap', 'Username', 'Bidang / Mapel', 'Role', 'Status'];
    const rows = teachers.map((t, idx) => [
      idx + 1,
      `"${t.nip || '-'}"`,
      `"${t.name}"`,
      `"${t.username}"`,
      `"${t.subject || 'Umum'}"`,
      `"${ROLE_LABELS[t.role] || t.role}"`,
      `"${t.isActive !== false ? 'AKTIF' : 'NONAKTIF'}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Data_Staf_RA_CBT_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const filteredTeachers = teachers.filter((t) => {
    const matchSearch =
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.nip && t.nip.includes(searchQuery)) ||
      (t.subject && t.subject.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchRole = roleFilter === 'all' || t.role === roleFilter;
    return matchSearch && matchRole;
  });

  return (
    <TeacherWorkspaceShell
      activePath="/teacher/teachers"
      workspaceTitle="Manajemen Staf, Guru & Proktor"
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: 'Staf & Pengawas' },
      ]}
    >
      <div className="space-y-6">
        <PageHeader
          eyebrow="Multi-Role Staff Directory"
          title="Manajemen Akun Guru, Proktor & Admin Sekolah"
          description="Kelola hak akses pengajar mata pelajaran, pengawas ruang ujian (proktor tanpa akses kunci jawaban), serta administrator sekolah."
          actions={
            <>
              <button
                type="button"
                onClick={() => setIsCloudModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <Cloud className="h-4 w-4 text-sky-600" />
                <span>Sinkron Cloud</span>
              </button>
              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-emerald-600" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <PlusCircle className="h-4 w-4 text-sky-400" />
                <span>Tambah Akun Staf</span>
              </button>
            </>
          }
        />

        <ToastNotification
          message={toastMsg}
          onDismiss={() => setToastMsg(null)}
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Akun Staf"
            value={`${teachers.length} Akun`}
            description="Multi-user terisolasi per sekolah"
            icon={GraduationCap}
            tone="navy"
          />
          <StatCard
            label="Akun Aktif"
            value={teachers.filter((t) => t.isActive !== false).length}
            description="Diizinkan masuk ke portal"
            tone="emerald"
          />
          <StatCard
            label="Proktor Ruang"
            value={teachers.filter((t) => t.role === 'proktor').length}
            description="Akses pemantauan sesi tanpa kunci soal"
            icon={MonitorCheck}
            tone="sky"
          />
          <StatCard
            label="Admin Sekolah"
            value={
              teachers.filter((t) => t.role === 'admin' || t.role === 'school_admin').length
            }
            description=" Pengelola akademik & keanggotaan"
            tone="amber"
          />
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari nama staf, NIP, username, atau bidang..."
                ariaLabel="Cari akun staf"
                className="min-w-[220px] flex-1"
              />
              <FilterDropdown
                label="Filter Peran Staf"
                value={roleFilter}
                onChange={(val) => setRoleFilter(val as 'all' | StaffRole)}
                options={[
                  { value: 'all', label: 'Semua Peran Staf' },
                  { value: 'guru', label: 'Guru Mata Pelajaran' },
                  { value: 'proktor', label: 'Proktor / Pengawas Ruang' },
                  { value: 'school_admin', label: 'Administrator Sekolah' },
                  { value: 'admin', label: 'Administrator CBT' },
                ]}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowPasswords(!showPasswords)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
            >
              {showPasswords ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              <span>{showPasswords ? 'Sembunyikan Sandi' : 'Tampilkan Sandi'}</span>
            </button>
          </div>

          <div
            role="region"
            aria-label="Tabel Akun Staf dan Pengajar"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-slate-200/80"
          >
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-3.5 py-3">No</th>
                  <th className="px-3.5 py-3">Nama Staf / Pengajar</th>
                  <th className="px-3.5 py-3">Username & NIP</th>
                  <th className="px-3.5 py-3">Bidang / Mapel</th>
                  <th className="px-3.5 py-3">Kata Sandi</th>
                  <th className="px-3.5 py-3">Peran</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada akun staf yang sesuai dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((t, idx) => (
                    <tr key={t.id} className="transition hover:bg-slate-50/80">
                      <td className="px-3.5 py-3.5 font-semibold text-slate-400">{idx + 1}</td>
                      <td className="px-3.5 py-3.5 font-bold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-[11px] font-black text-sky-400">
                            {t.name.charAt(0)}
                          </span>
                          <span>{t.name}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <p className="font-mono font-bold text-slate-800">{t.username}</p>
                        <p className="font-mono text-[10px] text-slate-400">
                          NIP: {t.nip || '-'}
                        </p>
                      </td>
                      <td className="px-3.5 py-3.5 font-medium text-slate-700">
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5">
                          {t.subject || 'Umum'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-800">
                          {showPasswords ? t.password || 'admin123' : '••••••••'}
                        </code>
                      </td>
                      <td className="px-3.5 py-3.5">
                        <StatusBadge
                          tone={
                            t.role === 'proktor'
                              ? 'info'
                              : t.role === 'admin' || t.role === 'school_admin'
                                ? 'purple'
                                : 'primary'
                          }
                          label={ROLE_LABELS[t.role] || t.role}
                        />
                      </td>
                      <td className="px-3.5 py-3.5">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(t.id)}
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                            t.isActive !== false
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {t.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="px-3.5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(t)}
                            aria-label={`Edit akun ${t.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-sky-50 hover:text-sky-700"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTeacher(t.id, t.name)}
                            aria-label={`Hapus akun ${t.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <Modal
        open={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        title={editingTeacherId ? 'Edit Akun Staf / Pengajar' : 'Tambah Akun Staf Baru'}
        description="Tetapkan peran dengan tepat: Proktor hanya dapat mengawasi sesi tanpa melihat kunci jawaban soal."
      >
        <form onSubmit={handleSaveTeacher} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
              Nama Lengkap & Gelar
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Dra. Nurul Hidayah, M.Pd"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                NIP (Opsional)
              </label>
              <input
                type="text"
                value={nip}
                onChange={(e) => setNip(e.target.value)}
                placeholder="19880101..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Bidang / Mata Pelajaran
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Matematika / Ruang Lab 1"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Username Login
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="proktor_lab1"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono font-bold outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Kata Sandi
              </label>
              <input
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Hak Akses / Peran
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-bold outline-none focus:border-slate-900"
              >
                <option value="guru">Guru Mata Pelajaran</option>
                <option value="proktor">Proktor / Pengawas Ruang</option>
                <option value="school_admin">Administrator Sekolah</option>
                <option value="admin">Administrator CBT</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Status Akun
              </label>
              <select
                value={isActive ? 'active' : 'inactive'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-bold outline-none focus:border-slate-900"
              >
                <option value="active">Aktif (Bisa Login)</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
          </div>

          {formError ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <ShieldAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsFormModalOpen(false)}
              className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-slate-950 px-5 py-2.5 font-bold text-white shadow-sm hover:bg-slate-800"
            >
              {editingTeacherId ? 'Perbarui Akun' : 'Simpan Akun Staf'}
            </button>
          </div>
        </form>
      </Modal>

      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadData}
      />
    </TeacherWorkspaceShell>
  );
}
