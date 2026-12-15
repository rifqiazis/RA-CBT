'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Cloud,
  Copy,
  Edit,
  FileText,
  KeyRound,
  Plus,
  Trash2,
  WifiOff,
} from 'lucide-react';
import type { Exam, ExamStatus } from '@/lib/types';
import { INITIAL_EXAMS } from '@/lib/store';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import { CloudSyncModal } from '@/components/CloudSyncModal';
import {
  TeacherWorkspaceShell,
  syncExamToRuntimeServer,
} from '@/components/teacher/TeacherWorkspaceShell';
import {
  Modal,
  PageHeader,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

export default function ExamPackagesPage() {
  const router = useRouter();
  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [activePackageId, setActivePackageId] = useState<string>(INITIAL_EXAMS[0].id);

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
  const [pkgAllowOffline, setPkgAllowOffline] = useState(true);

  const [notification, setNotification] = useState<string | null>(null);

  const loadLocalState = () => {
    const savedExams = localStorage.getItem('cbt_all_exam_packages');
    if (savedExams) {
      try {
        const parsed = JSON.parse(savedExams);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setExams(parsed);
        }
      } catch {}
    }

    const savedActive = localStorage.getItem('cbt_active_exam');
    if (savedActive) {
      try {
        const parsed: Exam = JSON.parse(savedActive);
        setActivePackageId(parsed.id);
      } catch {}
    }
  };

  useEffect(() => {
    loadLocalState();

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
    setTimeout(() => setNotification(null), 3200);
  };

  const saveExamsState = (updated: Exam[], newActiveId?: string, changedExam?: Exam) => {
    setExams(updated);
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(updated));

    const activeId = newActiveId || activePackageId;
    const activeExam = updated.find((e) => e.id === activeId) || updated[0];
    if (activeExam) {
      setActivePackageId(activeExam.id);
      localStorage.setItem('cbt_active_exam', JSON.stringify(activeExam));
    }

    if (changedExam) {
      syncExamToRuntimeServer(changedExam);
    } else if (activeExam) {
      syncExamToRuntimeServer(activeExam);
    }

    pushToCloudDatabase().then((res) => {
      if (res.success) {
        notify('Perubahan paket soal berhasil disimpan & disinkronkan!');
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
    setPkgAllowOffline(true);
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
    setPkgAllowOffline(exam.settings.allowOfflineMode ?? true);
    setModalOpen(true);
  };

  const handleSavePackage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgTitle.trim()) return;

    let updated: Exam[];
    let targetPkg: Exam | undefined;

    if (editPackageId) {
      updated = exams.map((ex) => {
        if (ex.id !== editPackageId) return ex;
        const edited: Exam = {
          ...ex,
          title: pkgTitle.trim(),
          packageCode: pkgCode.trim(),
          subject: pkgSubject.trim(),
          grade: pkgGrade.trim(),
          durationMinutes: pkgDuration,
          passingScore: pkgKKM,
          token: pkgToken.trim().toUpperCase(),
          settings: {
            ...ex.settings,
            allowOfflineMode: pkgAllowOffline,
          },
          updatedAt: new Date().toISOString(),
        };
        targetPkg = edited;
        return edited;
      });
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
          maxAttempts: 2,
          allowOfflineMode: pkgAllowOffline,
          releaseReport: true,
          showDiscussion: true,
        },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        questions: [],
      };
      targetPkg = newPkg;
      updated = [newPkg, ...exams];
      notify(`Paket baru '${pkgTitle}' berhasil dibuat!`);
    }

    saveExamsState(updated, undefined, targetPkg);
    setModalOpen(false);
  };

  const handleToggleStatus = (id: string) => {
    let toggled: Exam | undefined;
    const updated = exams.map((ex) => {
      if (ex.id === id) {
        const nextStatus: ExamStatus = ex.status === 'aktif' ? 'draft' : 'aktif';
        toggled = { ...ex, status: nextStatus, updatedAt: new Date().toISOString() };
        return toggled;
      }
      return ex;
    });
    saveExamsState(updated, undefined, toggled);
  };

  const handleSetActive = (exam: Exam) => {
    setActivePackageId(exam.id);
    localStorage.setItem('cbt_active_exam', JSON.stringify(exam));
    saveExamsState(exams, exam.id, exam);
    notify(`Paket '${exam.title}' disetel sebagai ujian aktif ruang CBT.`);
  };

  const handleManageQuestions = (exam: Exam) => {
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
    saveExamsState(updated, undefined, dup);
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
    <TeacherWorkspaceShell
      activePath="/teacher/packages"
      workspaceTitle="Manajemen Paket & Jadwal Ujian"
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: 'Paket & Jadwal Ujian' },
      ]}
    >
      <div className="space-y-6">
        <PageHeader
          eyebrow="Exam Package Orchestration"
          title="Manajemen Paket Soal & Token Ujian"
          description="Atur paket ujian aktif, kode token ruang asesmen, batas KKM, durasi pengerjaan, serta dukungan unduhan PWA Offline."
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
                onClick={handleOpenAdd}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <Plus className="h-4 w-4 text-sky-400" />
                <span>Tambah Paket Baru</span>
              </button>
            </>
          }
        />

        <ToastNotification
          message={notification}
          onDismiss={() => setNotification(null)}
        />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {exams.map((pkg) => {
            const isActive = pkg.id === activePackageId;
            return (
              <article
                key={pkg.id}
                className={`flex flex-col justify-between space-y-4 rounded-2xl border bg-white p-5 shadow-sm transition ${
                  isActive
                    ? 'border-slate-950 ring-4 ring-slate-950/5'
                    : 'border-slate-200/90 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-slate-950 px-2.5 py-1 font-mono text-[10px] font-bold text-white">
                      {pkg.packageCode}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {isActive ? (
                        <StatusBadge tone="info" label="Paket Utama" dot />
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(pkg.id)}
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold transition ${
                          pkg.status === 'aktif'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {pkg.status === 'aktif' ? 'Terbuka' : 'Draft'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h2 className="line-clamp-2 text-sm font-black leading-snug text-slate-950">
                      {pkg.title}
                    </h2>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {pkg.subject} · {pkg.grade}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-center text-xs">
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Soal
                      </span>
                      <span className="font-black text-slate-900">
                        {pkg.questions.length} Butir
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        Durasi
                      </span>
                      <span className="font-black text-slate-900">
                        {pkg.durationMinutes} Mnt
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-bold uppercase text-slate-400">
                        KKM
                      </span>
                      <span className="font-black text-slate-900">{pkg.passingScore}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-amber-900">
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Token Ruang</span>
                    </span>
                    <code className="rounded bg-amber-200/70 px-2 py-0.5 font-mono font-black text-amber-950">
                      {pkg.token || 'RACBT8'}
                    </code>
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <WifiOff className="h-3.5 w-3.5 text-sky-600" />
                      Mode Offline PWA:
                    </span>
                    <span className="font-bold text-slate-800">
                      {pkg.settings.allowOfflineMode !== false ? 'Diizinkan' : 'Khusus Online'}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleManageQuestions(pkg)}
                      className="flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
                    >
                      <FileText className="h-3.5 w-3.5 text-sky-400" />
                      <span>Kelola Soal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSetActive(pkg)}
                      disabled={isActive}
                      className={`min-h-[38px] rounded-xl px-3 py-2 text-xs font-bold transition ${
                        isActive
                          ? 'cursor-default border border-sky-200 bg-sky-50 text-sky-700'
                          : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isActive ? 'Aktif' : 'Jadikan Utama'}
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(pkg)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span>Salin</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(pkg)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-sky-700"
                    >
                      <Edit className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pkg.id, pkg.title)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadLocalState}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editPackageId ? 'Edit Paket Soal Ujian' : 'Buat Paket Soal Baru'}
        description="Konfigurasi identitas paket soal, token ruang ujian, durasi, dan izin PWA offline."
      >
        <form onSubmit={handleSavePackage} className="space-y-3.5 text-xs">
          <div>
            <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
              Judul Paket Asesmen
            </label>
            <input
              type="text"
              required
              value={pkgTitle}
              onChange={(e) => setPkgTitle(e.target.value)}
              placeholder="Contoh: Asesmen Sumatif Matematika Bab 3"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Kode Paket
              </label>
              <input
                type="text"
                required
                value={pkgCode}
                onChange={(e) => setPkgCode(e.target.value)}
                placeholder="MAT-VIII-01"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Token Ujian
              </label>
              <input
                type="text"
                required
                value={pkgToken}
                onChange={(e) => setPkgToken(e.target.value)}
                placeholder="RAMAT8"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 font-mono outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Mata Pelajaran
              </label>
              <input
                type="text"
                required
                value={pkgSubject}
                onChange={(e) => setPkgSubject(e.target.value)}
                placeholder="Matematika"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Kelas / Jenjang
              </label>
              <input
                type="text"
                required
                value={pkgGrade}
                onChange={(e) => setPkgGrade(e.target.value)}
                placeholder="Kelas VIII (SMP)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Durasi (Menit)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                required
                value={pkgDuration}
                onChange={(e) => setPkgDuration(parseInt(e.target.value, 10) || 45)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block font-bold uppercase tracking-wider text-slate-700">
                Nilai KKM
              </label>
              <input
                type="number"
                min={0}
                max={100}
                required
                value={pkgKKM}
                onChange={(e) => setPkgKKM(parseInt(e.target.value, 10) || 75)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 p-2.5 outline-none focus:border-slate-900"
              />
            </div>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div>
              <span className="block font-bold text-slate-900">
                Izinkan Unduhan Paket Offline (PWA)
              </span>
              <span className="text-[11px] text-slate-500">
                Siswa dapat menyiapkan soal & gambar tanpa kunci jawaban sebelum offline
              </span>
            </div>
            <input
              type="checkbox"
              checked={pkgAllowOffline}
              onChange={(e) => setPkgAllowOffline(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-slate-950"
            />
          </label>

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
              Simpan Paket Soal
            </button>
          </div>
        </form>
      </Modal>
    </TeacherWorkspaceShell>
  );
}
