'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  Edit,
  FileSpreadsheet,
  KeyRound,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { StudentUser } from '@/lib/types';
import { getStoredStudents, saveStoredStudents } from '@/lib/auth';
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

export default function StudentManagementPage() {
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [formNisn, setFormNisn] = useState('');
  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('VIII-A');
  const [formPin, setFormPin] = useState('1234');

  const [massImportOpen, setMassImportOpen] = useState(false);
  const [massCsvText, setMassCsvText] = useState('');
  const [massError, setMassError] = useState<string | null>(null);

  const [notification, setNotification] = useState<string | null>(null);

  const loadLocalStudents = () => {
    setStudents(getStoredStudents());
  };

  useEffect(() => {
    loadLocalStudents();

    fetchFromCloudDatabase().then((data) => {
      if (data && data.students && data.students.length > 0) {
        setStudents(data.students);
      }
    });
  }, []);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3200);
  };

  const handleOpenAdd = () => {
    setEditStudentId(null);
    setFormNisn(`0081234${(students.length + 1).toString().padStart(3, '0')}`);
    setFormName('');
    setFormClass('VIII-A');
    setFormPin('1234');
    setModalOpen(true);
  };

  const handleOpenEdit = (stu: StudentUser) => {
    setEditStudentId(stu.id);
    setFormNisn(stu.nisn);
    setFormName(stu.name);
    setFormClass(stu.className);
    setFormPin(stu.pin);
    setModalOpen(true);
  };

  const persistStudents = (updated: StudentUser[]) => {
    setStudents(updated);
    saveStoredStudents(updated);
    pushToCloudDatabase().then((res) => {
      if (res.success) {
        notify('Data siswa berhasil disimpan dan disinkronkan!');
      }
    });
  };

  const handleSaveStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formNisn.trim() || !formName.trim()) return;

    let updated: StudentUser[];
    if (editStudentId) {
      updated = students.map((s) =>
        s.id === editStudentId
          ? {
              ...s,
              nisn: formNisn.trim(),
              name: formName.trim(),
              className: formClass.trim(),
              pin: formPin.trim() || '1234',
            }
          : s
      );
      notify(`Data siswa ${formName} berhasil diperbarui!`);
    } else {
      const newStudent: StudentUser = {
        id: `stu_${Date.now()}`,
        nisn: formNisn.trim(),
        name: formName.trim(),
        className: formClass.trim(),
        pin: formPin.trim() || '1234',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      updated = [newStudent, ...students];
      notify(`Siswa baru ${formName} berhasil ditambahkan!`);
    }

    persistStudents(updated);
    setModalOpen(false);
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Yakin ingin menghapus data siswa ${name}?`)) {
      const updated = students.filter((s) => s.id !== id);
      persistStudents(updated);
      notify(`Siswa ${name} telah dihapus.`);
    }
  };

  const handleResetPin = (id: string, name: string) => {
    const updated = students.map((s) => (s.id === id ? { ...s, pin: '1234' } : s));
    persistStudents(updated);
    notify(`PIN siswa ${name} direset ke 1234.`);
  };

  const handleMassImport = () => {
    setMassError(null);
    if (!massCsvText.trim()) {
      setMassError('Silakan tempel data CSV siswa terlebih dahulu.');
      return;
    }

    const lines = massCsvText.trim().split('\n');
    const newStudents: StudentUser[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || (i === 0 && line.toLowerCase().includes('nisn'))) continue;

      const cols = line
        .split(/[,\t]/)
        .map((c) => c.trim().replace(/^["']|["']$/g, ''));
      if (cols.length >= 2) {
        const nisnVal = cols[0];
        const nameVal = cols[1];
        const classVal = cols[2] || 'VIII-A';
        const pinVal = cols[3] || '1234';

        if (nisnVal && nameVal) {
          newStudents.push({
            id: `stu_${Date.now()}_${i}`,
            nisn: nisnVal,
            name: nameVal,
            className: classVal,
            pin: pinVal,
            isActive: true,
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    if (newStudents.length === 0) {
      setMassError(
        'Tidak ada data valid yang ditemukan. Pastikan format: NISN, Nama, Kelas, PIN'
      );
      return;
    }

    const existingNisns = new Set(students.map((s) => s.nisn));
    const toAdd = newStudents.filter((s) => !existingNisns.has(s.nisn));
    const merged = [...toAdd, ...students];

    persistStudents(merged);
    setMassImportOpen(false);
    setMassCsvText('');
    notify(`Berhasil mengimpor ${toAdd.length} data siswa baru!`);
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.nisn.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = selectedClass === 'all' || s.className === selectedClass;
    return matchesSearch && matchesClass;
  });

  const availableClasses = Array.from(new Set(students.map((s) => s.className)));

  return (
    <TeacherWorkspaceShell
      activePath="/teacher/students"
      workspaceTitle="Manajemen Roster Siswa"
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: 'Data Siswa' },
      ]}
    >
      <div className="space-y-6">
        <PageHeader
          eyebrow="Student Identity & Roster"
          title="Manajemen Data Peserta Didik"
          description="Kelola akun siswa berbasis NISN, penempatan kelas, pengaturan PIN ujian, serta registrasi massal via CSV."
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
                onClick={() => setMassImportOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Impor Massal (CSV)</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAdd}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <UserPlus className="h-4 w-4 text-sky-400" />
                <span>Tambah Siswa</span>
              </button>
            </>
          }
        />

        <ToastNotification
          message={notification}
          onDismiss={() => setNotification(null)}
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Total Siswa Terdaftar"
            value={`${students.length} Siswa`}
            description="Terikat pada ruang sekolah aktif"
            icon={Users}
            tone="navy"
          />
          <StatCard
            label="Akun Aktif"
            value={students.filter((s) => s.isActive).length}
            description="Siap mengikuti ujian online & offline"
            tone="emerald"
          />
          <StatCard
            label="Rombongan Belajar"
            value={`${availableClasses.length} Kelas`}
            description={availableClasses.join(', ') || 'Belum ada kelas'}
            tone="sky"
          />
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Cari nama atau NISN siswa..."
                ariaLabel="Cari nama atau NISN siswa"
                className="min-w-[200px] flex-1"
              />
              <FilterDropdown
                label="Filter Kelas"
                value={selectedClass}
                onChange={setSelectedClass}
                options={[
                  { value: 'all', label: `Semua Kelas (${students.length})` },
                  ...availableClasses.map((cls) => ({
                    value: cls,
                    label: `Kelas ${cls} (${students.filter((s) => s.className === cls).length})`,
                  })),
                ]}
              />
            </div>

            <div className="text-xs font-semibold text-slate-500">
              Menampilkan{' '}
              <span className="font-black text-slate-950">{filteredStudents.length}</span> dari{' '}
              <span className="font-black text-slate-950">{students.length}</span> siswa
            </div>
          </div>

          <div
            role="region"
            aria-label="Tabel Data Siswa"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-slate-200/80"
          >
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-3.5 py-3">No</th>
                  <th className="px-3.5 py-3">NISN</th>
                  <th className="px-3.5 py-3">Nama Lengkap Siswa</th>
                  <th className="px-3.5 py-3">Kelas</th>
                  <th className="px-3.5 py-3">PIN Login</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                      Tidak ada data siswa yang cocok dengan pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((stu, idx) => (
                    <tr key={stu.id} className="transition hover:bg-slate-50/80">
                      <td className="px-3.5 py-3.5 font-semibold text-slate-400">{idx + 1}</td>
                      <td className="px-3.5 py-3.5">
                        <code className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-900">
                          {stu.nisn}
                        </code>
                      </td>
                      <td className="px-3.5 py-3.5 font-bold text-slate-900">{stu.name}</td>
                      <td className="px-3.5 py-3.5">
                        <span className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 font-bold text-sky-700">
                          {stu.className}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5 font-mono font-bold text-slate-600">
                        {stu.pin || '1234'}
                      </td>
                      <td className="px-3.5 py-3.5">
                        <StatusBadge
                          tone={stu.isActive ? 'success' : 'danger'}
                          label={stu.isActive ? 'Aktif' : 'Nonaktif'}
                        />
                      </td>
                      <td className="px-3.5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => handleResetPin(stu.id, stu.name)}
                            title="Reset PIN ke 1234"
                            aria-label={`Reset PIN ${stu.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-amber-50 hover:text-amber-700"
                          >
                            <KeyRound className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(stu)}
                            title="Edit Data Siswa"
                            aria-label={`Edit data ${stu.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-sky-50 hover:text-sky-700"
                          >
                            <Edit className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(stu.id, stu.name)}
                            title="Hapus Siswa"
                            aria-label={`Hapus ${stu.name}`}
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

      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadLocalStudents}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editStudentId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
        description="Pastikan NISN unik agar kuota kesempatan ujian dan sinkronisasi offline terikat dengan tepat."
      >
        <form onSubmit={handleSaveStudent} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
              Nomor Induk Siswa Nasional (NISN)
            </label>
            <input
              type="text"
              required
              value={formNisn}
              onChange={(e) => setFormNisn(e.target.value)}
              placeholder="Contoh: 0081234001"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
              Nama Lengkap Siswa
            </label>
            <input
              type="text"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Nama Siswa"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Kelas
              </label>
              <input
                type="text"
                required
                value={formClass}
                onChange={(e) => setFormClass(e.target.value)}
                placeholder="VIII-A"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                PIN Login
              </label>
              <input
                type="text"
                required
                value={formPin}
                onChange={(e) => setFormPin(e.target.value)}
                placeholder="1234"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-xl bg-slate-950 px-5 py-2.5 font-bold text-white shadow-sm hover:bg-slate-800"
            >
              Simpan Data Siswa
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={massImportOpen}
        onClose={() => setMassImportOpen(false)}
        title="Impor Massal Data Siswa (CSV / Excel)"
        description="Tempel baris data dari Excel atau Google Sheets dengan urutan kolom: NISN, Nama Siswa, Kelas, PIN."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3.5 text-xs">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-slate-600">
            Format kolom:{' '}
            <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-sky-700">
              NISN, Nama Siswa, Kelas, PIN
            </code>
          </div>

          <textarea
            rows={7}
            value={massCsvText}
            onChange={(e) => setMassCsvText(e.target.value)}
            placeholder={`0081234010, Budi Santoso, VIII-A, 1234\n0081234011, Siti Aminah, VIII-A, 1234`}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs outline-none focus:border-slate-900"
          />

          {massError ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-rose-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{massError}</span>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMassImportOpen(false)}
              className="rounded-xl px-4 py-2 font-bold text-slate-600 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleMassImport}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 font-bold text-white shadow-sm hover:bg-emerald-700"
            >
              Proses Impor Siswa
            </button>
          </div>
        </div>
      </Modal>
    </TeacherWorkspaceShell>
  );
}
