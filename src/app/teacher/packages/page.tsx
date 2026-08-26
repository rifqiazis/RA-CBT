'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Layers,
  Plus,
  ArrowLeft,
  BookOpen,
  Clock,
  Award,
  KeyRound,
  Edit,
  Trash2,
  Copy,
  CheckCircle,
  AlertCircle,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Cloud,
  FileText,
  PlusCircle,
  ExternalLink,
} from 'lucide-react';
import { Exam, ExamStatus } from '@/lib/types';
import { INITIAL_EXAMS } from '@/lib/store';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import { CloudSyncModal } from '@/components/CloudSyncModal';

export default function ExamPackagesPage() {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [activePackageId, setActivePackageId] = useState<string>(INITIAL_EXAMS[0].id);

  // New/Edit Package Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [editPackageId, setEditPackageId] = useState<string | null>(null);
  const [pkgTitle, setPkgTitle] = useState('');
  const [pkgCode, setPkgCode] = useState('');
  const [pkgSubject, setPkgSubject] = useState('Matematika');
  const [pkgGrade, setPkgGrade] = useState('Kelas VIII (SMP)');
  const [pkgDuration, setPkgDuration] = useState<number>(45);
  const [pkgKKM, setPkgKKM] = useState<number>(75);
  const [pkgToken, setPkgToken] = useState('RAEXAM');

  const [notification, setNotification] = useState<string | null>(null);

  const loadLocalState = () => {
    const savedExams = localStorage.getItem('cbt_all_exam_packages');
    if (savedExams) {
      try {
        const parsed = JSON.parse(savedExams);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setExams(parsed);
        }
      } catch (e) {}
    }

    const savedActive = localStorage.getItem('cbt_active_exam');
    if (savedActive) {
      try {
        const parsed: Exam = JSON.parse(savedActive);
        setActivePackageId(parsed.id);
      } catch (e) {}
    }
  };

  useEffect(() => {
    loadLocalState();

    // Pull latest state from cloud
    fetchFromCloudDatabase().then((data) => {
      if (data && data.exams && data.exams.length > 0) {
        setExams(data.exams);
        if (data.activeExamId) {
          setActivePackageId(data.activeExamId);
        }
      }
    });
  }, []);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3000);
  };

  const saveExamsState = (updated: Exam[], newActiveId?: string) => {
    setExams(updated);
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(updated));

    const activeId = newActiveId || activePackageId;
    const activeExam = updated.find((e) => e.id === activeId) || updated[0];
    if (activeExam) {
      setActivePackageId(activeExam.id);
      localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));
    }

    // Auto Push to Cloud Database so it's not wiped out by subsequent fetches
    pushToCloudDatabase().then((res) => {
      if (res.success) {
        notify('Perubahan paket soal berhasil disimpan & disinkronkan ke Cloud!');
      }
    });
  };

  const handleOpenAdd = () => {
    setEditPackageId(null);
    setPkgTitle('');
    setPkgCode(`PAKET-${(exams.length + 1).toString().padStart(2, '0')}`);
    setPkgSubject('Matematika');
    setPkgGrade('Kelas VIII (SMP)');
    setPkgDuration(45);
    setPkgKKM(75);
    setPkgToken(`RA${Math.floor(1000 + Math.random() * 9000)}`);
    setModalOpen(true);
  };

  const handleOpenEdit = (exam: Exam) => {
    setEditPackageId(exam.id);
    setPkgTitle(exam.title);
    setPkgCode(exam.packageCode);
    setPkgSubject(exam.subject);
    setPkgGrade(exam.grade);
    setPkgDuration(exam.durationMinutes);
    setPkgKKM(exam.passingScore);
    setPkgToken(exam.token || 'RAEXAM');
    setModalOpen(true);
  };

  const handleSavePackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgTitle.trim()) return;

    let updated: Exam[];
    if (editPackageId) {
      updated = exams.map((ex) =>
        ex.id === editPackageId
          ? {
              ...ex,
              title: pkgTitle.trim(),
              packageCode: pkgCode.trim(),
              subject: pkgSubject.trim(),
              grade: pkgGrade.trim(),
              durationMinutes: pkgDuration,
              passingScore: pkgKKM,
              token: pkgToken.trim().toUpperCase(),
              updatedAt: new Date().toISOString(),
            }
          : ex
      );
      notify(`Paket soal '${pkgTitle}' berhasil diperbarui!`);
    } else {
      const newPkg: Exam = {
        id: `exam-${Date.now()}`,
        packageCode: pkgCode.trim().toUpperCase(),
        title: pkgTitle.trim(),
        subject: pkgSubject.trim(),
        grade: pkgGrade.trim(),
        token: pkgToken.trim().toUpperCase(),
        status: 'aktif',
        durationMinutes: pkgDuration,
        passingScore: pkgKKM,
        settings: {
          shuffleQuestions: true,
          shuffleOptions: true,
          strictLockdown: true,
          maxViolationCount: 3,
          releaseReport: true,
          showDiscussion: true,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        questions: [],
      };
      updated = [newPkg, ...exams];
      notify(`Paket baru '${pkgTitle}' berhasil dibuat & disinkronkan ke Cloud!`);
    }

    saveExamsState(updated);
    setModalOpen(false);
  };

  const handleToggleStatus = (id: string) => {
    const updated = exams.map((ex) => {
      if (ex.id === id) {
        const nextStatus: ExamStatus = ex.status === 'aktif' ? 'draft' : 'aktif';
        return { ...ex, status: nextStatus };
      }
      return ex;
    });
    saveExamsState(updated);
  };

  const handleSetActive = (exam: Exam) => {
    setActivePackageId(exam.id);
    localStorage.setItem('cbt_active_exam', JSON.stringify(exam));
    saveExamsState(exams, exam.id);
    notify(`Paket '${exam.title}' disetel sebagai ujian aktif ruang CBT.`);
  };

  const handleManageQuestions = (exam: Exam) => {
    // Set as active package and navigate to teacher dashboard / editor
    setActivePackageId(exam.id);
    localStorage.setItem('cbt_active_exam', JSON.stringify(exam));
    router.push('/teacher');
  };

  const handleDuplicate = (exam: Exam) => {
    const dup: Exam = {
      ...exam,
      id: `exam-${Date.now()}`,
      packageCode: `${exam.packageCode}-SALIN`,
      title: `${exam.title} (Salinan)`,
      token: `RA${Math.floor(1000 + Math.random() * 9000)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const updated = [dup, ...exams];
    saveExamsState(updated);
    notify(`Paket '${exam.title}' berhasil diduplikasi!`);
  };

  const handleDelete = (id: string, title: string) => {
    if (exams.length <= 1) {
      alert('Minimal harus terdapat 1 paket ujian.');
      return;
    }
    if (confirm(`Yakin ingin menghapus paket '${title}'?`)) {
      const updated = exams.filter((e) => e.id !== id);
      saveExamsState(updated, updated[0].id);
      notify(`Paket '${title}' telah dihapus.`);
    }
  };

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
            <div className="w-11 h-11 bg-rose-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-rose-500/20">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Manajemen Paket Soal Ujian (RA-CBT)
              </h1>
              <p className="text-xs text-slate-500">
                Kelola multi-paket bank soal, token asesmen, durasi, dan KKM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCloudModalOpen(true)}
              className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4 text-brand-600" />
              <span>Sinkron Cloud</span>
            </button>

            <button
              onClick={handleOpenAdd}
              className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Paket Baru</span>
            </button>
          </div>
        </div>

        {/* Notification */}
        {notification && (
          <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up">
            <CheckCircle className="w-5 h-5" />
            <span>{notification}</span>
          </div>
        )}

        {/* Packages Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exams.map((pkg) => {
            const isActive = pkg.id === activePackageId;

            return (
              <div
                key={pkg.id}
                className={`bg-white rounded-3xl p-6 border-2 transition-all flex flex-col justify-between space-y-4 shadow-sm ${
                  isActive
                    ? 'border-brand-500 ring-4 ring-brand-500/10'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  {/* Top Badges */}
                  <div className="flex items-center justify-between">
                    <span className="px-2.5 py-1 bg-slate-900 text-white rounded-xl text-[10px] font-mono font-bold">
                      {pkg.packageCode}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isActive && (
                        <span className="px-2.5 py-0.5 bg-brand-100 text-brand-800 font-bold rounded-full text-[10px] border border-brand-200">
                          Sedang Aktif
                        </span>
                      )}
                      <button
                        onClick={() => handleToggleStatus(pkg.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border transition ${
                          pkg.status === 'aktif'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {pkg.status === 'aktif' ? 'Terbuka' : 'Draft'}
                      </button>
                    </div>
                  </div>

                  {/* Title & Subject */}
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-sm leading-snug line-clamp-2">
                      {pkg.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {pkg.subject} • {pkg.grade}
                    </p>
                  </div>

                  {/* Specs */}
                  <div className="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 rounded-2xl border border-slate-100 text-center text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block">Soal</span>
                      <span className="font-extrabold text-slate-800">{pkg.questions.length} Butir</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block">Waktu</span>
                      <span className="font-extrabold text-slate-800">{pkg.durationMinutes} Menit</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 font-bold block">KKM</span>
                      <span className="font-extrabold text-slate-800">{pkg.passingScore}</span>
                    </div>
                  </div>

                  {/* Token Pill */}
                  <div className="p-2 bg-amber-50 rounded-xl border border-amber-200/80 flex items-center justify-between text-xs">
                    <span className="text-amber-800 font-bold flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5" /> Token Ujian:
                    </span>
                    <span className="font-mono font-black text-amber-950 bg-amber-200/70 px-2 py-0.5 rounded">
                      {pkg.token || 'RACBT8'}
                    </span>
                  </div>
                </div>

                {/* Card Actions */}
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleManageQuestions(pkg)}
                      className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-sm"
                    >
                      <FileText className="w-3.5 h-3.5 text-brand-400" />
                      <span>Kelola / Isi Soal</span>
                    </button>

                    <button
                      onClick={() => handleSetActive(pkg)}
                      disabled={isActive}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition ${
                        isActive
                          ? 'bg-brand-50 text-brand-700 border border-brand-200 cursor-default'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {isActive ? 'Aktif' : 'Pilih'}
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-1">
                    <button
                      onClick={() => handleDuplicate(pkg)}
                      title="Duplikasi Paket"
                      className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 text-xs flex items-center gap-1"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Salin</span>
                    </button>
                    <button
                      onClick={() => handleOpenEdit(pkg)}
                      title="Edit Paket"
                      className="p-1.5 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-slate-100 text-xs flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Edit</span>
                    </button>
                    <button
                      onClick={() => handleDelete(pkg.id, pkg.title)}
                      title="Hapus Paket"
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-slate-100 text-xs flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span className="text-[10px]">Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cloud Sync Modal */}
      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadLocalState}
      />

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 animate-slide-up text-xs">
            <h3 className="font-extrabold text-slate-800 text-base pb-2 border-b border-slate-100">
              {editPackageId ? 'Edit Paket Soal' : 'Buat Paket Soal Baru'}
            </h3>

            <form onSubmit={handleSavePackage} className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Judul Paket Asesmen
                </label>
                <input
                  type="text"
                  required
                  value={pkgTitle}
                  onChange={(e) => setPkgTitle(e.target.value)}
                  placeholder="Contoh: Asesmen Matematika Bab 3"
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Kode Paket
                  </label>
                  <input
                    type="text"
                    required
                    value={pkgCode}
                    onChange={(e) => setPkgCode(e.target.value)}
                    placeholder="MAT-VIII-01"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Token Ujian
                  </label>
                  <input
                    type="text"
                    required
                    value={pkgToken}
                    onChange={(e) => setPkgToken(e.target.value)}
                    placeholder="RAMAT8"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Mata Pelajaran
                  </label>
                  <input
                    type="text"
                    required
                    value={pkgSubject}
                    onChange={(e) => setPkgSubject(e.target.value)}
                    placeholder="Matematika"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Kelas / Jenjang
                  </label>
                  <input
                    type="text"
                    required
                    value={pkgGrade}
                    onChange={(e) => setPkgGrade(e.target.value)}
                    placeholder="Kelas VIII (SMP)"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    required
                    value={pkgDuration}
                    onChange={(e) => setPkgDuration(parseInt(e.target.value, 10) || 45)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Nilai KKM
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={pkgKKM}
                    onChange={(e) => setPkgKKM(parseInt(e.target.value, 10) || 75)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-rose-500 focus:outline-none"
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
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-md"
                >
                  Simpan & Sinkronkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
