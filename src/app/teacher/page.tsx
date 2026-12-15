'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle,
  Cloud,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  PlusCircle,
  Printer,
  RefreshCw,
  Settings,
  Trash2,
  Users,
} from 'lucide-react';

import type { Exam, ExamPsychometricSummary, StudentSubmission } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS } from '@/lib/store';
import { analyzeExamPsychometrics, recalculateAllSubmissions } from '@/lib/analytics';
import { QuestionImportModal } from '@/components/QuestionImportModal';
import { PDFQuestionImportModal } from '@/components/PDFQuestionImportModal';
import { GoogleSheetsSyncModal } from '@/components/GoogleSheetsSyncModal';
import { CloudSyncModal } from '@/components/CloudSyncModal';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';
import {
  TeacherWorkspaceShell,
  syncExamToRuntimeServer,
} from '@/components/teacher/TeacherWorkspaceShell';
import {
  FilterDropdown,
  PageHeader,
  SearchInput,
  StatCard,
  StatusBadge,
  ToastNotification,
} from '@/components/ui';

export default function TeacherDashboardPage() {
  const router = useRouter();

  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [activeExam, setActiveExam] = useState<Exam>(INITIAL_EXAMS[0]);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);

  const [subSearchQuery, setSubSearchQuery] = useState('');
  const [subClassFilter, setSubClassFilter] = useState('all');
  const [subExamFilter, setSubExamFilter] = useState('all');
  const [isRefreshingSubs, setIsRefreshingSubs] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
  const [isCloudModalOpen, setIsCloudModalOpen] = useState(false);
  const [recalcSuccess, setRecalcSuccess] = useState(false);
  const [cloudSyncedToast, setCloudSyncedToast] = useState<string | null>(null);

  const notifyCloud = (msg: string) => {
    setCloudSyncedToast(msg);
    setTimeout(() => setCloudSyncedToast(null), 3200);
  };

  const loadLocalState = () => {
    const savedExams = localStorage.getItem('cbt_all_exam_packages');
    if (savedExams) {
      try {
        const parsed = JSON.parse(savedExams);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setExams(parsed);
          setActiveExam(parsed[0]);
        }
      } catch {}
    }

    const savedActiveExam = localStorage.getItem('cbt_active_exam');
    if (savedActiveExam) {
      try {
        const parsed: Exam = JSON.parse(savedActiveExam);
        setActiveExam(parsed);
      } catch {}
    }

    const savedSubs = localStorage.getItem('cbt_all_submissions');
    if (savedSubs) {
      try {
        const parsed = JSON.parse(savedSubs);
        if (Array.isArray(parsed)) {
          setSubmissions(parsed);
        }
      } catch {}
    }
  };

  const pullFreshCloudSubmissions = async () => {
    const data = await fetchFromCloudDatabase();
    if (data && data.submissions && Array.isArray(data.submissions)) {
      setSubmissions(data.submissions);
      if (typeof window !== 'undefined') {
        localStorage.setItem('cbt_all_submissions', JSON.stringify(data.submissions));
      }
    }
  };

  useEffect(() => {
    loadLocalState();
    pullFreshCloudSubmissions();

    const interval = setInterval(() => {
      pullFreshCloudSubmissions();
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const handleSelectPackage = (examId: string) => {
    const found = exams.find((e) => e.id === examId);
    if (found) {
      setActiveExam(found);
      localStorage.setItem('cbt_active_exam', JSON.stringify(found));
    }
  };

  const updateExamSettings = (key: keyof Exam['settings'], value: boolean) => {
    const updated: Exam = {
      ...activeExam,
      settings: {
        ...activeExam.settings,
        [key]: value,
      },
      updatedAt: new Date().toISOString(),
    };
    setActiveExam(updated);
    localStorage.setItem('cbt_active_exam', JSON.stringify(updated));

    const updatedExams = exams.map((e) => (e.id === updated.id ? updated : e));
    setExams(updatedExams);
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(updatedExams));

    syncExamToRuntimeServer(updated);
    pushToCloudDatabase();
  };

  const handleRecalculate = () => {
    const recalculated = recalculateAllSubmissions(submissions, activeExam);
    setSubmissions(recalculated);
    localStorage.setItem('cbt_all_submissions', JSON.stringify(recalculated));

    setRecalcSuccess(true);
    setTimeout(() => setRecalcSuccess(false), 2500);
    pushToCloudDatabase().then(() => {
      notifyCloud('Nilai siswa berhasil direkalkulasi & disinkronkan ke Cloud!');
    });
  };

  const handleImportQuestions = (newQuestions: Exam['questions']) => {
    const updatedExam: Exam = {
      ...activeExam,
      questions: [...activeExam.questions, ...newQuestions],
      updatedAt: new Date().toISOString(),
    };
    setActiveExam(updatedExam);
    localStorage.setItem('cbt_active_exam', JSON.stringify(updatedExam));

    const updatedExams = exams.map((e) => (e.id === updatedExam.id ? updatedExam : e));
    setExams(updatedExams);
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(updatedExams));

    const recalculated = recalculateAllSubmissions(submissions, updatedExam);
    setSubmissions(recalculated);
    localStorage.setItem('cbt_all_submissions', JSON.stringify(recalculated));

    syncExamToRuntimeServer(updatedExam);
    pushToCloudDatabase().then((res) => {
      if (res.success) {
        notifyCloud('Soal baru & rekalkulasi nilai berhasil disimpan ke Cloud!');
      }
    });
  };

  const handleDeleteSubmission = (id: string, studentName: string) => {
    if (confirm(`Yakin ingin menghapus lembar jawaban & nilai siswa '${studentName}'?`)) {
      const updated = submissions.filter((s) => s.id !== id);
      setSubmissions(updated);
      localStorage.setItem('cbt_all_submissions', JSON.stringify(updated));
      pushToCloudDatabase().then(() => {
        notifyCloud(`Nilai ${studentName} berhasil dihapus.`);
      });
    }
  };

  const handleClearAllSubmissions = () => {
    if (
      confirm(
        'PERINGATAN: Yakin ingin menghapus SELURUH lembar jawaban & nilai siswa untuk memulai sesi baru?'
      )
    ) {
      setSubmissions([]);
      localStorage.setItem('cbt_all_submissions', JSON.stringify([]));
      pushToCloudDatabase().then(() => {
        notifyCloud('Seluruh data nilai siswa telah dikosongkan.');
      });
    }
  };

  const handleExportCSV = () => {
    const targetExam = activeExam;
    const filtered = submissions.filter((s) =>
      subExamFilter === 'active' ? s.examId === targetExam.id : true
    );

    if (filtered.length === 0) {
      alert('Tidak ada data nilai siswa untuk diekspor.');
      return;
    }

    const headers = [
      'No',
      'NISN',
      'Nama Siswa',
      'Kelas',
      'Paket Ujian',
      'Skor Akhir (100)',
      'Status KKM',
      'KKM Target',
      'Jumlah Pelanggaran',
      'Durasi Pengerjaan (Menit)',
      'Waktu Mulai',
      'Waktu Selesai',
    ];

    const rows = filtered.map((sub, idx) => {
      const pkg = exams.find((e) => e.id === sub.examId) || activeExam;
      return [
        idx + 1,
        `"${sub.studentId}"`,
        `"${sub.studentName}"`,
        `"${sub.studentClass}"`,
        `"${pkg.title}"`,
        sub.scorePercentage,
        `"${sub.isPassed ? 'LULUS' : 'REMEDIAL'}"`,
        pkg.passingScore,
        sub.violationCount,
        Math.round(sub.durationSpentSeconds / 60),
        `"${new Date(sub.startedAt).toLocaleString('id-ID')}"`,
        `"${new Date(sub.submittedAt).toLocaleString('id-ID')}"`,
      ];
    });

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap_Nilai_${activeExam.packageCode}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePrintPDF = () => {
    const targetExam = activeExam;
    const filtered = submissions.filter((s) =>
      subExamFilter === 'active' ? s.examId === targetExam.id : true
    );

    if (filtered.length === 0) {
      alert('Tidak ada data nilai siswa untuk dicetak.');
      return;
    }

    const avgScore =
      filtered.length > 0
        ? (filtered.reduce((acc, s) => acc + s.scorePercentage, 0) / filtered.length).toFixed(1)
        : '0';
    const passedCount = filtered.filter((s) => s.isPassed).length;
    const passPercentage =
      filtered.length > 0 ? ((passedCount / filtered.length) * 100).toFixed(0) : '0';

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Izinkan pop-up peramban untuk mencetak/menyimpan PDF.');
      return;
    }

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="utf-8">
        <title>Rekapitulasi Nilai Asesmen - ${targetExam.title}</title>
        <style>
          body { font-family: 'Segoe UI', Arial, sans-serif; margin: 30px; color: #1e293b; line-height: 1.4; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 20px; text-transform: uppercase; letter-spacing: 0.5px; }
          .header h2 { margin: 4px 0 0 0; font-size: 15px; font-weight: normal; color: #475569; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 12px; margin-bottom: 16px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #e2e8f0; }
          .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
          .stat-box { border: 1px solid #cbd5e1; padding: 10px; border-radius: 6px; text-align: center; background: #f1f5f9; }
          .stat-box .val { font-size: 18px; font-weight: bold; color: #0f172a; }
          .stat-box .lbl { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: bold; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 10px; }
          th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
          th { background-color: #0f172a; color: white; text-transform: uppercase; font-size: 10px; }
          tr:nth-child(even) { background-color: #f8fafc; }
          .text-center { text-align: center; }
          .badge-lulus { background: #dcfce7; color: #166534; font-weight: bold; padding: 2px 6px; border-radius: 4px; }
          .badge-remedial { background: #ffe4e6; color: #9f1239; font-weight: bold; padding: 2px 6px; border-radius: 4px; }
          .signatures { margin-top: 40px; display: flex; justify-content: space-between; font-size: 12px; }
          .sign-col { width: 200px; text-align: center; }
          @media print {
            body { margin: 15mm; }
            button { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>DAFTAR REKAPITULASI HASIL ASESMEN UJIAN (RA-CBT)</h1>
          <h2>${targetExam.title} • Kode: ${targetExam.packageCode}</h2>
        </div>

        <div class="meta-grid">
          <div><b>Mata Pelajaran:</b> ${targetExam.subject}</div>
          <div><b>Kelas / Jenjang:</b> ${targetExam.grade}</div>
          <div><b>Standar KKM:</b> ${targetExam.passingScore} Poin</div>
          <div><b>Tanggal Cetak:</b> ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>

        <div class="stats-grid">
          <div class="stat-box">
            <div class="val">${filtered.length}</div>
            <div class="lbl">Total Peserta</div>
          </div>
          <div class="stat-box">
            <div class="val">${avgScore}</div>
            <div class="lbl">Rata-Rata Nilai</div>
          </div>
          <div class="stat-box">
            <div class="val">${passedCount} Siswa</div>
            <div class="lbl">Tuntas KKM</div>
          </div>
          <div class="stat-box">
            <div class="val">${passPercentage}%</div>
            <div class="lbl">% Kelulusan</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="text-center" style="width: 30px;">No</th>
              <th>NISN</th>
              <th>Nama Lengkap Siswa</th>
              <th class="text-center">Kelas</th>
              <th class="text-center">Nilai (100)</th>
              <th class="text-center">Status</th>
              <th class="text-center">Durasi</th>
              <th class="text-center">Pelanggaran</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map(
                (sub, idx) => `
              <tr>
                <td class="text-center">${idx + 1}</td>
                <td style="font-family: monospace;">${sub.studentId}</td>
                <td><b>${sub.studentName}</b></td>
                <td class="text-center">${sub.studentClass}</td>
                <td class="text-center" style="font-weight: bold; font-size: 13px;">${sub.scorePercentage}</td>
                <td class="text-center">
                  <span class="${sub.isPassed ? 'badge-lulus' : 'badge-remedial'}">
                    ${sub.isPassed ? 'LULUS' : 'REMEDIAL'}
                  </span>
                </td>
                <td class="text-center">${Math.round(sub.durationSpentSeconds / 60)} mnt</td>
                <td class="text-center">${sub.violationCount === 0 ? 'Tertib (0)' : sub.violationCount + ' Peringatan'}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>

        <div class="signatures">
          <div class="sign-col">
            <p>Mengetahui,<br>Kepala Sekolah / Proktor</p>
            <br><br><br>
            <p><b>( ________________________ )</b></p>
          </div>
          <div class="sign-col">
            <p>Guru Pengampu Mata Pelajaran,<br>${targetExam.subject}</p>
            <br><br><br>
            <p><b>( ________________________ )</b></p>
          </div>
        </div>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 500);
          }
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const summary: ExamPsychometricSummary = analyzeExamPsychometrics(activeExam, submissions);

  const filteredSubmissions = submissions.filter((sub) => {
    const matchSearch =
      sub.studentName.toLowerCase().includes(subSearchQuery.toLowerCase()) ||
      sub.studentId.toLowerCase().includes(subSearchQuery.toLowerCase());
    const matchClass = subClassFilter === 'all' || sub.studentClass === subClassFilter;
    const matchExam = subExamFilter === 'all' || sub.examId === activeExam.id;
    return matchSearch && matchClass && matchExam;
  });

  const availableSubClasses = Array.from(new Set(submissions.map((s) => s.studentClass)));

  return (
    <TeacherWorkspaceShell
      activePath="/teacher"
      workspaceTitle="Dashboard Pengajar & Evaluasi"
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: 'Overview & Nilai Siswa' },
      ]}
    >
      <div className="space-y-6">
        <PageHeader
          eyebrow="Teacher Assessment Console"
          title="Evaluasi Bank Soal & Rekapitulasi Nilai"
          description="Kelola distribusi paket asesmen, pengaturan PWA offline, bank soal bergambar & KaTeX, serta unduh laporan hasil evaluasi siswa."
          badges={<StatusBadge status={activeExam.status} dot />}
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
                onClick={() => setIsSheetsModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <span>Google Sheets</span>
              </button>
              <button
                type="button"
                onClick={() => router.push(`/teacher/analytics/${activeExam.id}`)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <BarChart3 className="h-4 w-4 text-sky-400" />
                <span>Analisis Psikometrik</span>
              </button>
            </>
          }
        />

        <ToastNotification
          message={cloudSyncedToast}
          onDismiss={() => setCloudSyncedToast(null)}
        />

        {/* Active Exam Selector Bar */}
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-sky-400">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="active-package-select"
                className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400"
              >
                Paket Ujian yang Sedang Dikelola
              </label>
              <select
                id="active-package-select"
                value={activeExam.id}
                onChange={(e) => handleSelectPackage(e.target.value)}
                className="mt-1 max-w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 sm:text-sm"
              >
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    [{ex.packageCode}] {ex.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-700">
              Token:{' '}
              <code className="font-mono font-black text-sky-700">
                {activeExam.token || 'RACBT8'}
              </code>
            </span>
            <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-700">
              KKM: {activeExam.passingScore}
            </span>
            <span className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-1.5 font-bold text-sky-700">
              Batas Coba: {activeExam.settings.maxAttempts ?? 2}x
            </span>
          </div>
        </section>

        {/* KPI Cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Butir Soal"
            value={`${activeExam.questions.length} Butir`}
            description={`Durasi pengerjaan ${activeExam.durationMinutes} menit`}
            icon={FileText}
            tone="navy"
          />
          <StatCard
            label="Peserta Tersubmit"
            value={`${submissions.length} Siswa`}
            description={`Tingkat ketuntasan KKM: ${summary.passPercentage}%`}
            icon={Users}
            tone="sky"
          />
          <StatCard
            label="Rata-Rata Nilai"
            value={summary.averageScore}
            description={`Tertinggi ${summary.highestScore} · Terendah ${summary.lowestScore}`}
            icon={Award}
            tone="emerald"
          />
          <StatCard
            label="Indikator Revisi Soal"
            value={`${summary.alertsCount} Isu`}
            description="Pengecoh tidak efektif atau daya beda rendah"
            icon={AlertTriangle}
            tone="amber"
            href={`/teacher/analytics/${activeExam.id}`}
          />
        </section>

        {/* Exam Controls & Settings Card */}
        <section className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-slate-950">
                <Settings className="h-4 w-4 text-sky-600" />
                <span>Pengaturan Keamanan, PWA Offline & Visibilitas Rapor</span>
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Setiap perubahan otomatis memperbarui paket ujian server tanpa membuka kunci jawaban ke perangkat siswa.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRecalculate}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                recalcSuccess
                  ? 'border-emerald-700 bg-emerald-600 text-white'
                  : 'border-slate-950 bg-slate-950 text-white shadow-sm hover:bg-slate-800'
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${recalcSuccess ? 'animate-spin' : ''}`} />
              <span>
                {recalcSuccess
                  ? 'Nilai Berhasil Direkalkulasi!'
                  : 'Rekalkulasi Nilai Siswa'}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                key: 'releaseReport' as const,
                title: 'Rilis Rapor Pintar',
                desc: 'Siswa melihat skor akhir pasca-submit',
                enabled: activeExam.settings.releaseReport,
              },
              {
                key: 'showDiscussion' as const,
                title: 'Buka Pembahasan',
                desc: 'Tampilkan langkah pembahasan di rapor',
                enabled: activeExam.settings.showDiscussion,
              },
              {
                key: 'strictLockdown' as const,
                title: 'Lockdown Ujian',
                desc: 'Deteksi pindah tab & kunci seleksi naskah',
                enabled: activeExam.settings.strictLockdown,
              },
              {
                key: 'allowOfflineMode' as const,
                title: 'Izinkan Mode Offline PWA',
                desc: 'Siswa dapat mengunduh paket terenkripsi',
                enabled: activeExam.settings.allowOfflineMode ?? true,
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5"
              >
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-500">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(item.enabled)}
                  aria-label={item.title}
                  onClick={() => updateExamSettings(item.key, !item.enabled)}
                  className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                    item.enabled ? 'bg-emerald-600' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${
                      item.enabled ? 'left-6' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Question Bank Management & Importers */}
        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-base font-black text-slate-950">
                Bank Soal Paket [{activeExam.packageCode}] ({activeExam.questions.length} Butir)
              </h2>
              <p className="text-xs text-slate-500">
                Mendukung formula matematika KaTeX, multi-gambar per butir & opsi, serta ekstraksi soal PDF/CSV.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPdfModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <FileText className="h-4 w-4 text-rose-600" />
                <span>Unggah Soal PDF</span>
              </button>

              <button
                type="button"
                onClick={() => setIsImportModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                <span>Impor CSV</span>
              </button>

              <button
                type="button"
                onClick={() => router.push('/teacher/editor')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <PlusCircle className="h-4 w-4 text-sky-400" />
                <span>Tulis Soal Baru</span>
              </button>
            </div>
          </div>

          {activeExam.questions.length === 0 ? (
            <div className="space-y-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              <p className="font-semibold text-slate-700">
                Paket ujian ini belum memiliki butir soal.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPdfModalOpen(true)}
                  className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white"
                >
                  Ekstrak dari File PDF
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/teacher/editor')}
                  className="rounded-xl bg-slate-950 px-4 py-2 font-bold text-white"
                >
                  Tulis Soal Manual
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {activeExam.questions.map((q, idx) => {
                const assetCount = (q.assets?.length ?? 0) + (q.imageUrl ? 1 : 0);
                return (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-2 py-3 transition hover:bg-slate-50"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-black text-slate-700">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{q.topic}</span>
                          <StatusBadge
                            label={q.difficulty}
                            tone={
                              q.difficulty === 'Sulit'
                                ? 'danger'
                                : q.difficulty === 'Mudah'
                                  ? 'success'
                                  : 'warning'
                            }
                          />
                          <span className="text-[11px] font-semibold text-slate-400">
                            Bobot: {q.weight} Poin
                          </span>
                          {assetCount > 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                              <ImageIcon className="h-3 w-3" />
                              {assetCount} Gambar
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 max-w-2xl truncate text-slate-600">{q.prompt}</p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-800">
                        Kunci: {q.correctOptionId}
                      </span>
                      <button
                        type="button"
                        onClick={() => router.push(`/teacher/editor?edit=${q.id}`)}
                        aria-label={`Edit butir soal nomor ${idx + 1}`}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-700 transition hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-sky-600" />
                        <span>Edit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Student Submissions Table */}
        <section className="space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-slate-950">
                  Lembar Jawaban & Rekapitulasi Nilai Siswa
                </h2>
                <StatusBadge
                  tone="info"
                  label={`${submissions.length} Lembar Jawaban`}
                />
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Penilaian dihitung otomatis di sisi server termasuk sinkronisasi paket ujian offline.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setIsRefreshingSubs(true);
                  await pullFreshCloudSubmissions();
                  loadLocalState();
                  setTimeout(() => setIsRefreshingSubs(false), 600);
                  notifyCloud('Daftar nilai siswa berhasil diperbarui!');
                }}
                disabled={isRefreshingSubs}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isRefreshingSubs ? 'animate-spin text-sky-600' : 'text-slate-600'}`}
                />
                <span>{isRefreshingSubs ? 'Menarik Nilai...' : 'Segarkan Nilai'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPDF}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-950 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5 text-sky-400" />
                <span>Cetak / PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </button>

              {submissions.length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearAllSubmissions}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Reset Sesi</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 lg:flex-row lg:items-center">
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <SearchInput
                value={subSearchQuery}
                onChange={setSubSearchQuery}
                placeholder="Cari nama atau NISN siswa..."
                ariaLabel="Cari nama atau NISN siswa"
                className="min-w-[200px] flex-1"
              />
              <FilterDropdown
                label="Filter Kelas"
                value={subClassFilter}
                onChange={setSubClassFilter}
                options={[
                  { value: 'all', label: 'Semua Kelas' },
                  ...availableSubClasses.map((cls) => ({
                    value: cls,
                    label: `Kelas ${cls}`,
                  })),
                ]}
              />
              <FilterDropdown
                label="Filter Paket Ujian"
                value={subExamFilter}
                onChange={setSubExamFilter}
                options={[
                  { value: 'all', label: `Semua Paket (${exams.length})` },
                  { value: 'active', label: `Paket Aktif (${activeExam.packageCode})` },
                ]}
              />
            </div>

            <div className="text-xs font-semibold text-slate-500">
              Menampilkan{' '}
              <span className="font-black text-slate-950">{filteredSubmissions.length}</span>{' '}
              hasil ujian
            </div>
          </div>

          {/* Responsive Table Region */}
          <div
            role="region"
            aria-label="Tabel Rekapitulasi Nilai Siswa"
            tabIndex={0}
            className="overflow-x-auto rounded-xl border border-slate-200/80"
          >
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                  <th className="px-3.5 py-3">No</th>
                  <th className="px-3.5 py-3">Siswa</th>
                  <th className="px-3.5 py-3">Kelas</th>
                  <th className="px-3.5 py-3">Paket</th>
                  <th className="px-3.5 py-3">Skor Akhir</th>
                  <th className="px-3.5 py-3">Status KKM</th>
                  <th className="px-3.5 py-3">Integritas</th>
                  <th className="px-3.5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                      Belum ada lembar jawaban siswa yang cocok dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredSubmissions.map((sub, idx) => {
                    const subPkg = exams.find((e) => e.id === sub.examId) || activeExam;
                    return (
                      <tr key={sub.id} className="transition hover:bg-slate-50/80">
                        <td className="px-3.5 py-3.5 font-semibold text-slate-400">
                          {idx + 1}
                        </td>
                        <td className="px-3.5 py-3.5">
                          <p className="font-bold text-slate-900">{sub.studentName}</p>
                          <p className="font-mono text-[11px] text-slate-400">{sub.studentId}</p>
                        </td>
                        <td className="px-3.5 py-3.5 font-semibold text-slate-600">
                          {sub.studentClass}
                        </td>
                        <td className="px-3.5 py-3.5">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                            {subPkg.packageCode}
                          </span>
                        </td>
                        <td className="px-3.5 py-3.5">
                          <span className="text-sm font-black text-slate-950">
                            {sub.scorePercentage}
                          </span>
                          <span className="text-[11px] text-slate-400">/100</span>
                        </td>
                        <td className="px-3.5 py-3.5">
                          <StatusBadge
                            tone={sub.isPassed ? 'success' : 'danger'}
                            label={sub.isPassed ? 'Lulus KKM' : 'Remedial'}
                          />
                        </td>
                        <td className="px-3.5 py-3.5">
                          {sub.violationCount === 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle className="h-3.5 w-3.5" />
                              Tertib (0)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              {sub.violationCount} Peringatan
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => router.push(`/report/${sub.id}`)}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold text-sky-700 transition hover:bg-sky-100"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Rapor</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSubmission(sub.id, sub.studentName)}
                              aria-label={`Hapus nilai ${sub.studentName}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={loadLocalState}
      />

      <PDFQuestionImportModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        onImport={handleImportQuestions}
      />

      <QuestionImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportQuestions}
      />

      <GoogleSheetsSyncModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        exam={activeExam}
        submissions={submissions}
        summary={summary}
      />
    </TeacherWorkspaceShell>
  );
}
