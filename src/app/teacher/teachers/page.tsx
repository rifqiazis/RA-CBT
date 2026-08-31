'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  GraduationCap,
  PlusCircle,
  Search,
  Edit3,
  Trash2,
  CheckCircle,
  XCircle,
  KeyRound,
  Eye,
  EyeOff,
  ArrowLeft,
  Cloud,
  FileSpreadsheet,
  Download,
  ShieldAlert,
  Sparkles,
  BookOpen,
  UserCheck,
} from 'lucide-react';
import { TeacherUser } from '@/lib/types';
import { INITIAL_TEACHERS } from '@/lib/store';
import { getStoredTeachers, saveStoredTeachers, getAuthSession } from '@/lib/auth';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import { CloudSyncModal } from '@/components/CloudSyncModal';

export default function TeacherRosterManagementPage() {
  const router = useRouter();

  const [teachers, setTeachers] = useState<TeacherUser[]>(INITIAL_TEACHERS);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'guru' | 'admin'>('all');
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Add / Edit Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [nip, setNip] = useState('');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [subject, setSubject] = useState('');
  const [role, setRole] = useState<'guru' | 'admin'>('guru');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Show password column toggle
  const [showPasswords, setShowPasswords] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const loadData = async () => {
    // 1. Try local storage first
    const local = getStoredTeachers();
    setTeachers(local);

    // 2. Fetch fresh from Cloud Database
    const cloudData = await fetchFromCloudDatabase();
    if (cloudData && cloudData.teachers && Array.isArray(cloudData.teachers)) {
      setTeachers(cloudData.teachers);
      saveStoredTeachers(cloudData.teachers);
    }
  };

  useEffect(() => {
    const session = getAuthSession();
    if (!session || (session.user.role !== 'guru' && session.user.role !== 'admin')) {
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
      setFormError('Nama lengkap guru wajib diisi.');
      return;
    }

    // Check duplicate username
    const isDuplicate = teachers.some(
      (t) =>
        t.id !== editingTeacherId &&
        (t.username.toLowerCase() === cleanUsername ||
          (cleanNip && t.nip && t.nip === cleanNip))
    );

    if (isDuplicate) {
      setFormError('Username atau NIP sudah digunakan oleh akun pengajar lain.');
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

    // Auto push to Cloud DB
    pushToCloudDatabase().then((res) => {
      if (res.success) {
        showToast('Data guru berhasil disimpan & disinkronkan ke Cloud!');
      }
    });
  };

  const handleDeleteTeacher = (id: string, teacherName: string) => {
    if (teachers.length <= 1) {
      alert('Tidak dapat menghapus. Sistem harus memiliki minimal 1 akun pengajar/administrator.');
      return;
    }

    if (confirm(`Yakin ingin menghapus akun pengajar '${teacherName}'?`)) {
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
      t.id === id ? { ...t, isActive: t.isActive === false ? true : false } : t
    );
    setTeachers(updated);
    saveStoredTeachers(updated);
    pushToCloudDatabase().then(() => {
      showToast('Status akun guru berhasil diperbarui.');
    });
  };

  const handleExportCSV = () => {
    const headers = ['No', 'NIP', 'Nama Lengkap', 'Username', 'Mata Pelajaran', 'Role', 'Status'];
    const rows = teachers.map((t, idx) => [
      idx + 1,
      `"${t.nip || '-'}"`,
      `"${t.name}"`,
      `"${t.username}"`,
      `"${t.subject || 'Umum'}"`,
      `"${t.role.toUpperCase()}"`,
      `"${t.isActive !== false ? 'AKTIF' : 'NONAKTIF'}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Data_Guru_RA_CBT_${new Date().toISOString().split('T')[0]}.csv`;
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
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/teacher')}
              className="p-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl border border-slate-200 shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 bg-rose-600 text-white rounded-2xl flex items-center justify-center shadow-md font-black text-sm">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <span>Manajemen Akun Guru & Pengajar</span>
                <span className="px-2 py-0.5 bg-rose-100 text-rose-800 text-[11px] font-bold rounded-full">
                  Multi-User
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Kelola hak akses pengajar, mata pelajaran yang diampu, dan kata sandi login guru
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsCloudModalOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4" />
              <span>Simpan ke Cloud</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Export CSV</span>
            </button>

            <button
              onClick={handleOpenCreateModal}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4 text-rose-400" />
              <span>Tambah Guru Baru</span>
            </button>
          </div>
        </header>

        {/* Toast Notification */}
        {toastMsg && (
          <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up">
            <CheckCircle className="w-5 h-5" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Summary Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Guru Terdaftar</div>
            <div className="text-3xl font-black text-slate-900 mt-1">{teachers.length} Orang</div>
            <p className="text-[11px] text-slate-400 mt-1">Multi-user siap login</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Akun Aktif</div>
            <div className="text-3xl font-black text-emerald-600 mt-1">
              {teachers.filter((t) => t.isActive !== false).length}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Memiliki izin akses</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Administrator</div>
            <div className="text-3xl font-black text-rose-600 mt-1">
              {teachers.filter((t) => t.role === 'admin').length}
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Hak akses penuh</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mata Pelajaran</div>
            <div className="text-3xl font-black text-brand-600 mt-1">
              {new Set(teachers.map((t) => t.subject || 'Umum')).size} Mapel
            </div>
            <p className="text-[11px] text-slate-400 mt-1">Bidang studi aktif</p>
          </div>
        </div>

        {/* Teachers Table Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-slate-800 text-base">
                Daftar Akun Pengajar ({filteredTeachers.length} Akun)
              </h3>
              <p className="text-xs text-slate-500">
                Setiap guru dapat login secara mandiri menggunakan Username/NIP dan Kata Sandi masing-masing
              </p>
            </div>

            <button
              onClick={() => setShowPasswords(!showPasswords)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{showPasswords ? 'Sembunyikan Sandi' : 'Tampilkan Sandi'}</span>
            </button>
          </div>

          {/* Search & Role Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama guru, NIP, username, atau mata pelajaran..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-rose-500 focus:outline-none"
              >
                <option value="all">Semua Peran (Guru & Admin)</option>
                <option value="guru">Guru Mata Pelajaran</option>
                <option value="admin">Administrator CBT</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Nama Pengajar</th>
                  <th className="py-3 px-3">Username & NIP</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  <th className="py-3 px-3">Kata Sandi</th>
                  <th className="py-3 px-3">Peran</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Tidak ada akun guru yang sesuai dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredTeachers.map((t, idx) => (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-3 text-slate-400 font-semibold">{idx + 1}</td>
                      <td className="py-3.5 px-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-800 font-bold flex items-center justify-center text-[11px] shrink-0">
                            {t.name.charAt(0)}
                          </div>
                          <span>{t.name}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-mono font-bold text-slate-800">{t.username}</p>
                        <p className="text-[10px] text-slate-400 font-mono">NIP: {t.nip || '-'}</p>
                      </td>
                      <td className="py-3.5 px-3 font-medium text-slate-700">
                        <span className="px-2 py-0.5 bg-slate-100 rounded-md border border-slate-200">
                          {t.subject || 'Umum'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-800">
                          {showPasswords ? t.password || 'admin123' : '••••••••'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] uppercase border ${
                            t.role === 'admin'
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-brand-100 text-brand-800 border-brand-200'
                          }`}
                        >
                          {t.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <button
                          onClick={() => handleToggleStatus(t.id)}
                          className={`px-2 py-0.5 rounded-full font-bold text-[10px] border transition ${
                            t.isActive !== false
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                              : 'bg-slate-200 text-slate-600 border-slate-300 hover:bg-slate-300'
                          }`}
                          title="Klik untuk mengubah status aktif/nonaktif"
                        >
                          {t.isActive !== false ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenEditModal(t)}
                            className="p-1.5 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-slate-100 transition"
                            title="Edit Data Guru"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteTeacher(t.id, t.name)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                            title="Hapus Akun Guru"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add / Edit Teacher Modal */}
      {isFormModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-200 space-y-5 animate-scale-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-rose-600" />
                <span>{editingTeacherId ? 'Edit Data Pengajar' : 'Tambah Guru / Pengajar Baru'}</span>
              </h3>
              <button
                onClick={() => setIsFormModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTeacher} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nama Lengkap & Gelar Guru
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Dra. Nurul Hidayah, M.Pd"
                  className="w-full text-xs font-medium px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    NIP (Opsional)
                  </label>
                  <input
                    type="text"
                    value={nip}
                    onChange={(e) => setNip(e.target.value)}
                    placeholder="19880101..."
                    className="w-full text-xs font-mono px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Matematika, IPA, dll"
                    className="w-full text-xs font-medium px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Username Login
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="guru_matematika"
                    className="w-full text-xs font-mono font-bold px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Kata Sandi
                  </label>
                  <input
                    type="text"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full text-xs font-mono px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Hak Akses / Peran
                  </label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as any)}
                    className="w-full text-xs font-bold px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="guru">Guru Mata Pelajaran</option>
                    <option value="admin">Administrator CBT</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Status Akun
                  </label>
                  <select
                    value={isActive ? 'active' : 'inactive'}
                    onChange={(e) => setIsActive(e.target.value === 'active')}
                    className="w-full text-xs font-bold px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  >
                    <option value="active">Aktif (Bisa Login)</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition shadow-md"
                >
                  {editingTeacherId ? 'Perbarui Akun Guru' : 'Simpan Akun Guru'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cloud Sync Modal */}
      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadData}
      />
    </div>
  );
}
