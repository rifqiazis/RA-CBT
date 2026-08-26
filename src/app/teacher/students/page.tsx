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
} from 'lucide-react';
import { StudentUser } from '@/lib/types';
import { getStoredStudents, saveStoredStudents } from '@/lib/auth';

export default function StudentManagementPage() {
  const router = useRouter();
  const [students, setStudents] = useState<StudentUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');

  // Add/Edit Student Modal
  const [modalOpen, setModalOpen] = useState(false);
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

  useEffect(() => {
    setStudents(getStoredStudents());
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

    setStudents(updated);
    saveStoredStudents(updated);
    setModalOpen(false);
  };

  const handleDelete = (id: string, name: string) => {
    if (confirm(`Yakin ingin menghapus data siswa ${name}?`)) {
      const updated = students.filter((s) => s.id !== id);
      setStudents(updated);
      saveStoredStudents(updated);
      notify(`Siswa ${name} telah dihapus.`);
    }
  };

  const handleResetPin = (id: string, name: string) => {
    const updated = students.map((s) =>
      s.id === id ? { ...s, pin: '1234' } : s
    );
    setStudents(updated);
    saveStoredStudents(updated);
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
      setMassError('Format data tidak sesuai. Pastikan menggunakan format: NISN, Nama, Kelas, PIN');
      return;
    }

    const updated = [...newStudents, ...students];
    setStudents(updated);
    saveStoredStudents(updated);
    setMassImportOpen(false);
    setMassCsvText('');
    notify(`Berhasil mengimpor ${newStudents.length} data siswa baru!`);
  };

  // Filtered list
  const filteredStudents = students.filter((s) => {
    const matchClass = selectedClass === 'all' || s.className === selectedClass;
    const matchQuery =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.nisn.includes(searchQuery);
    return matchClass && matchQuery;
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
                Manajemen Data Siswa (Roster)
              </h1>
              <p className="text-xs text-slate-500">
                Kelola akun siswa, NISN, kelas, dan PIN login untuk ujian RA-CBT
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMassImportOpen(true)}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Impor Massal (CSV)</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              <span>Tambah Siswa Baru</span>
            </button>
          </div>
        </div>

        {/* Toast Notification */}
        {notification && (
          <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up">
            <CheckCircle2 className="w-5 h-5" />
            <span>{notification}</span>
          </div>
        )}

        {/* Filter and Search Bar */}
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa atau NISN..."
                className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-400" />
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              className="text-xs font-bold py-2.5 px-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              <option value="all">Semua Kelas ({students.length} Siswa)</option>
              {availableClasses.map((cls) => (
                <option key={cls} value={cls}>
                  Kelas {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Students Table */}
        <div className="bg-white rounded-3xl p-6 border border-slate-200/90 shadow-md">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">NISN</th>
                  <th className="py-3 px-3">Nama Lengkap Siswa</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">PIN Login</th>
                  <th className="py-3 px-3">Status</th>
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
                      <td className="py-3.5 px-3 font-mono font-bold text-slate-800">{stu.nisn}</td>
                      <td className="py-3.5 px-3 font-bold text-slate-900">{stu.name}</td>
                      <td className="py-3.5 px-3">
                        <span className="px-2.5 py-0.5 bg-brand-50 text-brand-800 font-bold rounded-lg border border-brand-200">
                          {stu.className}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-slate-600">
                        <span className="bg-slate-100 px-2 py-0.5 rounded font-bold">{stu.pin}</span>
                      </td>
                      <td className="py-3.5 px-3">
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded text-[10px]">
                          Aktif
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right space-x-1">
                        <button
                          onClick={() => handleResetPin(stu.id, stu.name)}
                          title="Reset PIN ke 1234"
                          className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-100"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenEdit(stu)}
                          title="Edit Siswa"
                          className="p-1.5 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-slate-100"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(stu.id, stu.name)}
                          title="Hapus Siswa"
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 space-y-5 animate-slide-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-800 text-base">
                {editStudentId ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  NISN (Nomor Induk Siswa Nasional)
                </label>
                <input
                  type="text"
                  required
                  value={formNisn}
                  onChange={(e) => setFormNisn(e.target.value)}
                  placeholder="Contoh: 0081234008"
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono"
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
                  placeholder="Contoh: Budi Santoso"
                  className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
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
                    placeholder="Contoh: VIII-A"
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    PIN Login Siswa
                  </label>
                  <input
                    type="text"
                    required
                    value={formPin}
                    onChange={(e) => setFormPin(e.target.value)}
                    placeholder="1234"
                    className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-slate-600 hover:text-slate-800 font-bold rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl shadow-md"
                >
                  Simpan Siswa
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mass Import Modal */}
      {massImportOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl border border-slate-200 space-y-4 animate-slide-up text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <span>Impor Massal Data Siswa (CSV / Excel)</span>
              </h3>
              <button
                onClick={() => setMassImportOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-slate-500">
              Tempel data siswa dengan format kolom: <code className="bg-slate-100 p-1 rounded font-bold">NISN, Nama Lengkap, Kelas, PIN</code>
            </p>

            <textarea
              rows={7}
              value={massCsvText}
              onChange={(e) => setMassCsvText(e.target.value)}
              placeholder="0081234010, Andika Pratama, VIII-A, 1234&#10;0081234011, Clara Salsabila, VIII-B, 1234&#10;0081234012, Doni Saputra, VIII-A, 1234"
              className="w-full font-mono text-xs p-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />

            {massError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{massError}</span>
              </div>
            )}

            <div className="pt-2 flex justify-end gap-2">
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
