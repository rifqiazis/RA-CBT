'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users,
  UserPlus,
  ArrowLeft,
  Search,
  Filter,
  Trash2,
  Edit,
  KeyRound,
  FileSpreadsheet,
  Check,
  X,
  AlertCircle,
  Sparkles,
  CheckCircle2,
  Cloud,
} from 'lucide-react';
import { StudentUser } from '@/lib/types';
import { getStoredStudents, saveStoredStudents } from '@/lib/auth';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import { CloudSyncModal } from '@/components/CloudSyncModal';

export default function StudentManagementPage() {
  const router = useRouter();
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');

  // Add/Edit Student Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [editStudentId, setEditStudentId] = useState<string | null>(null);
  const [formNisn, setFormNisn] = useState('');
  const [formName, setFormName] = useState('');
  const [formClass, setFormClass] = useState('VIII-A');
  const [formPin, setFormPin] = useState('1234');

  // Mass Import Modal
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
    setTimeout(() => setNotification(null), 3000);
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
        notify('Data siswa berhasil disimpan dan disinkronkan ke Cloud!');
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
    const updated = students.map((s) =>
      s.id === id ? { ...s, pin: '1234' } : s
    );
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

      const cols = line.split(/[,\t]/).map((c) => c.trim().replace(/^["']|["']$/g, ''));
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
      setMassError('Tidak ada data valid yang ditemukan. Pastikan format: NISN, Nama, Kelas, PIN');
      return;
    }

    // Merge without duplicate NISN
    const existingNisns = new Set(students.map((s) => s.nisn));
    const toAdd = newStudents.filter((s) => !existingNisns.has(s.nisn));
    const merged = [...toAdd, ...students];

    persistStudents(merged);
    setMassImportOpen(false);
    setMassCsvText('');
    notify(`Berhasil mengimpor ${toAdd.length} data siswa baru!`);
  };

  // Filter students
  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.nisn.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = selectedClass === 'all' || s.className === selectedClass;
    return matchesSearch && matchesClass;
  });

  const availableClasses = Array.from(new Set(students.map((s) => s.className)));

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/teacher')}
              className="p-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl border border-slate-200 shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 bg-brand-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-brand-500/20">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Manajemen Data Siswa (Roster RA-CBT)
              </h1>
              <p className="text-xs text-slate-500">
                Kelola akun siswa, registrasi massal, dan pengaturan PIN login
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCloudModalOpen(true)}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4 text-brand-600" />
              <span>Sinkron Cloud</span>
            </button>

            <button
              onClick={() => setMassImportOpen(true)}
              className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Impor Massal (CSV)</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4 text-brand-400" />
              <span>Tambah Siswa</span>
            </button>
          </div>
        </div>

        {/* Notification Toast */}
        {notification && (
          <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up">
            <CheckCircle2 className="w-5 h-5" />
            <span>{notification}</span>
          </div>
        )}

        {/* Filters & Search Bar */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[280px]">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama atau NISN siswa..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>

            {/* Class Filter */}
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-slate-400" />
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="all">Semua Kelas ({students.length})</option>
                {availableClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls} ({students.filter((s) => s.className === cls).length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs font-bold text-slate-500">
            Menampilkan <span className="text-slate-900">{filteredStudents.length}</span> dari{' '}
            <span className="text-slate-900">{students.length}</span> siswa
          </div>
        </div>

        {/* Student Table */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-4">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">NISN</th>
                  <th className="py-3 px-3">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">PIN Login</th>
                  <th className="py-3 px-3">Status Akun</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      Tidak ada data siswa yang cocok dengan pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((stu, idx) => (
                    <tr key={stu.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3.5 px-3 font-semibold text-slate-400">{idx + 1}</td>
                      <td className="py-3.5 px-3">
                        <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                          {stu.nisn}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-bold text-slate-800">{stu.name}</td>
                      <td className="py-3.5 px-3">
                        <span className="px-2.5 py-1 bg-brand-50 text-brand-700 font-bold rounded-lg border border-brand-200">
                          {stu.className}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-mono font-bold text-slate-600">
                        {stu.pin || '1234'}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                            stu.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {stu.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleResetPin(stu.id, stu.name)}
                            title="Reset PIN ke 1234"
                            className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-100 transition"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(stu)}
                            title="Edit Data Siswa"
                            className="p-1.5 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-slate-100 transition"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(stu.id, stu.name)}
                            title="Hapus Siswa"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 transition"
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

      {/* Cloud Sync Modal */}
      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadLocalStudents}
      />

      {/* Add / Edit Student Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 animate-slide-up text-xs">
            <h3 className="font-extrabold text-slate-800 text-base pb-2 border-b border-slate-100">
              {editStudentId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
            </h3>

            <form onSubmit={handleSaveStudent} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nomor Induk Siswa Nasional (NISN)
                </label>
                <input
                  type="text"
                  required
                  value={formNisn}
                  onChange={(e) => setFormNisn(e.target.value)}
                  placeholder="Contoh: 0081234001"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Nama Lengkap Siswa
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Nama Siswa"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Kelas
                  </label>
                  <input
                    type="text"
                    required
                    value={formClass}
                    onChange={(e) => setFormClass(e.target.value)}
                    placeholder="VIII-A"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    PIN Login (Default: 1234)
                  </label>
                  <input
                    type="text"
                    required
                    value={formPin}
                    onChange={(e) => setFormPin(e.target.value)}
                    placeholder="1234"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-bold rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md"
                >
                  Simpan & Sinkronkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mass Import Modal */}
      {massImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-200 space-y-4 animate-slide-up text-xs">
            <h3 className="font-extrabold text-slate-800 text-base pb-2 border-b border-slate-100 flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              <span>Impor Massal Data Siswa (CSV / Excel)</span>
            </h3>

            <p className="text-slate-600 leading-relaxed">
              Salin data dari Excel atau Google Sheets dan tempel di bawah. Format kolom yang didukung:
              <br />
              <code className="bg-slate-100 px-2 py-0.5 rounded font-mono text-[11px] text-brand-700">
                NISN, Nama Siswa, Kelas, PIN
              </code>
            </p>

            <textarea
              rows={8}
              value={massCsvText}
              onChange={(e) => setMassCsvText(e.target.value)}
              placeholder="0081234010, Budi Santoso, VIII-A, 1234&#10;0081234011, Siti Aminah, VIII-A, 1234&#10;0081234012, Doni Setiawan, VIII-B, 1234"
              className="w-full p-3 bg-slate-50 border border-slate-300 rounded-2xl font-mono text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />

            {massError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{massError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMassImportOpen(false)}
                className="px-4 py-2 text-slate-600 hover:text-slate-800 font-bold rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleMassImport}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md"
              >
                Proses Impor Siswa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
