'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  GraduationCap,
  PlusCircle,
  FileSpreadsheet,
  BarChart3,
  RefreshCw,
  Edit3,
  Eye,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Settings,
  Lock,
  Unlock,
  Sparkles,
  Users,
  Award,
  ArrowLeft,
  Layers,
  FileText,
  LogOut,
  Cloud,
  Download,
  Printer,
  Trash2,
  Search,
  Filter,
} from 'lucide-react';

import { Exam, StudentSubmission, ExamPsychometricSummary } from '@/lib/types';
import { INITIAL_EXAMS, INITIAL_SUBMISSIONS } from '@/lib/store';
import { analyzeExamPsychometrics, recalculateAllSubmissions } from '@/lib/analytics';
import { QuestionImportModal } from '@/components/QuestionImportModal';
import { PDFQuestionImportModal } from '@/components/PDFQuestionImportModal';
import { GoogleSheetsSyncModal } from '@/components/GoogleSheetsSyncModal';
import { CloudSyncModal } from '@/components/CloudSyncModal';
import { getAuthSession, logout } from '@/lib/auth';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';

export default function TeacherDashboardPage() {
  const router = useRouter();

  const [exams, setExams] = useState<Exam[]>(INITIAL_EXAMS);
  const [activeExam, setActiveExam] = useState<Exam>(INITIAL_EXAMS[0]);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);

  // Submissions search & filter state (Default to 'all' to show all student scores)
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
    setTimeout(() => setCloudSyncedToast(null), 3000);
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
      } catch (e) {}
    }

    const savedActiveExam = localStorage.getItem('cbt_active_exam');
    if (savedActiveExam) {
      try {
        const parsed: Exam = JSON.parse(savedActiveExam);
        setActiveExam(parsed);
      } catch (e) {}
    }

    const savedSubs = localStorage.getItem('cbt_all_submissions');
    if (savedSubs) {
      try {
        const parsed = JSON.parse(savedSubs);
        if (Array.isArray(parsed)) {
          setSubmissions(parsed);
        }
      } catch (e) {}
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

  // Load from local storage and poll cloud fetch periodically
  useEffect(() => {
    loadLocalState();
    pullFreshCloudSubmissions();

    // Auto-refresh submissions every 10 seconds while on dashboard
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

  // Save changes to active exam & auto push to cloud
  const updateExamSettings = (key: keyof Exam['settings'], value: boolean) => {
    const updated = {
      ...activeExam,
      settings: {
        ...activeExam.settings,
        [key]: value,
      },
      updatedAt: new Date().toISOString(),
    };
    setActiveExam(updated);
    localStorage.setItem('cbt_active_exam', JSON.stringify(updated));

    // Update in packages array
    const updatedExams = exams.map((e) => (e.id === updated.id ? updated : e));
    setExams(updatedExams);
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(updatedExams));

    pushToCloudDatabase();
  };

  // Recalculate all submissions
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

  // Handle mass question import (CSV or PDF)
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

    // Automatically recalculate existing submissions for consistency
    const recalculated = recalculateAllSubmissions(submissions, updatedExam);
    setSubmissions(recalculated);
    localStorage.setItem('cbt_all_submissions', JSON.stringify(recalculated));

    // Auto-save to cloud
    pushToCloudDatabase().then((res) => {
      if (res.success) {
        notifyCloud('Soal baru & rekalkulasi nilai berhasil disimpan ke Cloud!');
      }
    });
  };

  // Delete Individual Submission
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

  // Clear All Submissions
  const handleClearAllSubmissions = () => {
    if (confirm('PERINGATAN: Yakin ingin menghapus SELURUH lembar jawaban & nilai siswa untuk memulai sesi baru?')) {
      setSubmissions([]);
      localStorage.setItem('cbt_all_submissions', JSON.stringify([]));
      pushToCloudDatabase().then(() => {
        notifyCloud('Seluruh data nilai siswa telah dikosongkan.');
      });
    }
  };

  // Export Submissions to CSV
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

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap_Nilai_${activeExam.packageCode}_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Export Submissions to PDF / Print Official Report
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
          .text-right { text-align: right; }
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

  // Compute psychometrics
  const summary: ExamPsychometricSummary = analyzeExamPsychometrics(activeExam, submissions);

  // Filter Submissions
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
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/')}
              className="p-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl border border-slate-200 shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 bg-slate-900 text-white rounded-2xl flex items-center justify-center shadow-md font-black text-sm">
              RA
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
                <span>Panel Pengajar & Evaluasi</span>
                <span className="px-2 py-0.5 bg-rose-100 text-rose-800 text-[11px] font-bold rounded-full">
                  RA-CBT
                </span>
              </h1>
              <p className="text-xs text-slate-500">
                Pusat manajemen paket soal, data siswa, analisis butir, dan database cloud
              </p>
            </div>
          </div>

          {/* Quick Management Hub */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsCloudModalOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-brand-600 to-brand-500 hover:from-brand-700 hover:to-brand-600 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-1.5"
            >
              <Cloud className="w-4 h-4" />
              <span>Simpan ke Cloud / Backup</span>
            </button>

            <button
              onClick={() => router.push('/teacher/packages')}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <Layers className="w-4 h-4 text-rose-600" />
              <span>Paket Soal ({exams.length})</span>
            </button>

            <button
              onClick={() => router.push('/teacher/students')}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <Users className="w-4 h-4 text-brand-600" />
              <span>Data Siswa</span>
            </button>

            <button
              onClick={() => router.push('/teacher/teachers')}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
            >
              <GraduationCap className="w-4 h-4 text-rose-600" />
              <span>Data Guru</span>
            </button>

            <button
              onClick={() => router.push(`/teacher/analytics/${activeExam.id}`)}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition shadow-sm flex items-center gap-1.5"
            >
              <BarChart3 className="w-4 h-4 text-brand-400" />
              <span>Analisis Butir</span>
            </button>
          </div>
        </header>

        {/* Cloud Sync Toast */}
        {cloudSyncedToast && (
          <div className="p-4 bg-emerald-600 text-white font-bold text-xs rounded-2xl shadow-lg flex items-center gap-2 animate-slide-up">
            <CheckCircle className="w-5 h-5" />
            <span>{cloudSyncedToast}</span>
          </div>
        )}

        {/* Active Exam Selector Bar */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-50 text-rose-700 rounded-2xl">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Paket Ujian yang Sedang Dikelola
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <select
                  value={activeExam.id}
                  onChange={(e) => handleSelectPackage(e.target.value)}
                  className="font-bold text-sm text-slate-800 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 focus:ring-2 focus:ring-rose-500 focus:outline-none"
                >
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      [{ex.packageCode}] {ex.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="bg-slate-100 text-slate-700 font-bold px-3 py-1.5 rounded-xl border border-slate-200">
              Token: <code className="font-mono text-brand-600 font-black">{activeExam.token || 'RACBT8'}</code>
            </span>
            <span className="bg-emerald-50 text-emerald-700 font-bold px-3 py-1.5 rounded-xl border border-emerald-200">
              KKM: {activeExam.passingScore}
            </span>
          </div>
        </div>

        {/* Exam Information & Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Soal</div>
            <div className="text-3xl font-black text-slate-900 mt-1">{activeExam.questions.length} Butir</div>
            <p className="text-[11px] text-slate-400 mt-1">Waktu: {activeExam.durationMinutes} Menit</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Peserta Ujian</div>
            <div className="text-3xl font-black text-slate-900 mt-1">{submissions.length} Siswa</div>
            <p className="text-[11px] text-slate-400 mt-1">Tuntas KKM: {summary.passPercentage}%</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Rata-Rata Nilai</div>
            <div className="text-3xl font-black text-brand-600 mt-1">{summary.averageScore}</div>
            <p className="text-[11px] text-slate-400 mt-1">Tertinggi: {summary.highestScore} • Terendah: {summary.lowestScore}</p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Peringatan Soal</div>
            <div className="text-3xl font-black text-amber-600 mt-1">{summary.alertsCount} Isu</div>
            <p className="text-[11px] text-slate-400 mt-1">Pengecoh tidak aktif / ambigu</p>
          </div>
        </div>

        {/* Exam Controls & Settings Card */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                <Settings className="w-5 h-5 text-brand-600" />
                <span>Pengaturan & Kontrol Distribusi Ujian</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Kendali keamanan, pengacakan soal, dan visibilitas rapor murid
              </p>
            </div>

            {/* Recalculate Button */}
            <button
              onClick={handleRecalculate}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold transition flex items-center gap-2 border ${
                recalcSuccess
                  ? 'bg-emerald-600 text-white border-emerald-700'
                  : 'bg-slate-900 hover:bg-slate-800 text-white border-slate-950 shadow-sm'
              }`}
            >
              <RefreshCw className={`w-4 h-4 ${recalcSuccess ? 'animate-spin' : ''}`} />
              <span>{recalcSuccess ? 'Nilai Berhasil Direkalkulasi!' : 'Hitung Ulang Nilai Siswa (Recalculate)'}</span>
            </button>
          </div>

          {/* Toggle Switches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            {/* Release Report Toggle */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Rilis Rapor Pintar ke Murid</p>
                <p className="text-[11px] text-slate-500">Murid dapat melihat skor setelah submit</p>
              </div>
              <button
                onClick={() => updateExamSettings('releaseReport', !activeExam.settings.releaseReport)}
                className={`w-12 h-6 rounded-full transition-colors relative ${
                  activeExam.settings.releaseReport ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    activeExam.settings.releaseReport ? 'left-7' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Show Discussion Toggle */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Buka Kunci & Pembahasan</p>
                <p className="text-[11px] text-slate-500">Izinkan murid meninjau langkah jawaban</p>
              </div>
              <button
                onClick={() => updateExamSettings('showDiscussion', !activeExam.settings.showDiscussion)}
                className={`w-12 h-6 rounded-full transition-colors relative ${
                  activeExam.settings.showDiscussion ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    activeExam.settings.showDiscussion ? 'left-7' : 'left-1'
                  }`}
                />
              </button>
            </div>

            {/* Strict Lockdown Toggle */}
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-800">Lockdown & Anti-Curang</p>
                <p className="text-[11px] text-slate-500">Blokir copy-paste & deteksi tab switch</p>
              </div>
              <button
                onClick={() => updateExamSettings('strictLockdown', !activeExam.settings.strictLockdown)}
                className={`w-12 h-6 rounded-full transition-colors relative ${
                  activeExam.settings.strictLockdown ? 'bg-emerald-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-transform ${
                    activeExam.settings.strictLockdown ? 'left-7' : 'left-1'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        {/* Question Bank Management & Importers */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-slate-800 text-base">
                Daftar Butir Soal Paket [{activeExam.packageCode}] ({activeExam.questions.length} Butir)
              </h3>
              <p className="text-xs text-slate-500">
                Mendukung formula matematika KaTeX, gambar, dan ekstraksi naskah soal PDF
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* PDF Question Importer Button */}
              <button
                onClick={() => setIsPdfModalOpen(true)}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                <FileText className="w-4 h-4 text-rose-600" />
                <span>Unggah Soal PDF</span>
              </button>

              <button
                onClick={() => setIsImportModalOpen(true)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl text-xs font-bold transition flex items-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Impor CSV</span>
              </button>

              <button
                onClick={() => router.push('/teacher/editor')}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
              >
                <PlusCircle className="w-4 h-4 text-brand-400" />
                <span>Tulis Soal Baru</span>
              </button>
            </div>
          </div>

          {/* Questions Mini List */}
          {activeExam.questions.length === 0 ? (
            <div className="p-8 bg-slate-50 rounded-2xl border border-slate-200 text-center text-slate-500 text-xs space-y-3">
              <p>Paket ujian ini belum memiliki butir soal.</p>
              <div className="flex justify-center gap-2">
                <button
                  onClick={() => setIsPdfModalOpen(true)}
                  className="px-4 py-2 bg-rose-600 text-white rounded-xl font-bold"
                >
                  Ekstrak dari File PDF
                </button>
                <button
                  onClick={() => router.push('/teacher/editor')}
                  className="px-4 py-2 bg-slate-900 text-white rounded-xl font-bold"
                >
                  Tulis Soal Manual
                </button>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {activeExam.questions.map((q, idx) => (
                <div key={q.id} className="py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 px-2 rounded-xl">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-slate-100 text-slate-700 font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-800">{q.topic}</span>
                        <span className="px-2 py-0.5 bg-slate-200 text-slate-700 rounded-md font-semibold text-[10px]">
                          {q.difficulty}
                        </span>
                        <span className="text-slate-400 text-[11px]">Bobot: {q.weight} Poin</span>
                      </div>
                      <p className="text-slate-600 truncate max-w-lg mt-0.5">{q.prompt}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg font-bold">
                      Kunci: {q.correctOptionId}
                    </span>
                    <button
                      onClick={() => router.push(`/teacher/editor?edit=${q.id}`)}
                      className="p-1.5 text-slate-400 hover:text-brand-600 rounded-lg hover:bg-slate-100"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Student Submissions Table - Full Featured & Unlimited */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                <span>Lembar Jawaban & Rekapitulasi Nilai Siswa</span>
                <span className="px-2.5 py-0.5 bg-brand-100 text-brand-800 text-xs font-bold rounded-full">
                  {submissions.length} Total Nilai
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Unduh rekapitulasi nilai dalam format PDF resmi atau Excel (CSV), serta kelola lembar jawaban
              </p>
            </div>

            {/* Export & Action Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={async () => {
                  setIsRefreshingSubs(true);
                  await pullFreshCloudSubmissions();
                  loadLocalState();
                  setTimeout(() => setIsRefreshingSubs(false), 600);
                  notifyCloud('Daftar nilai siswa berhasil diperbarui dari Cloud Database!');
                }}
                disabled={isRefreshingSubs}
                className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold transition border border-slate-200 shadow-sm flex items-center gap-1.5"
                title="Tarik Nilai Siswa Terbaru yang Baru Saja Submit"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshingSubs ? 'animate-spin text-brand-600' : 'text-slate-600'}`} />
                <span>{isRefreshingSubs ? 'Menarik Nilai...' : 'Tarik Nilai Terbaru'}</span>
              </button>

              <button
                onClick={handlePrintPDF}
                className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-2xl text-xs font-bold transition shadow-sm flex items-center gap-1.5"
                title="Cetak atau Simpan PDF Laporan Rekapitulasi Resmi"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Download PDF</span>
              </button>

              <button
                onClick={handleExportCSV}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition shadow-sm flex items-center gap-1.5"
                title="Download Data Nilai ke Excel CSV"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV (Excel)</span>
              </button>

              {submissions.length > 0 && (
                <button
                  onClick={handleClearAllSubmissions}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 rounded-2xl text-xs font-bold transition border border-slate-200 flex items-center gap-1.5"
                  title="Hapus Seluruh Lembar Jawaban"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Hapus Semua</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
              {/* Search input */}
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={subSearchQuery}
                  onChange={(e) => setSubSearchQuery(e.target.value)}
                  placeholder="Cari nama atau NISN siswa..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>

              {/* Class Filter */}
              <select
                value={subClassFilter}
                onChange={(e) => setSubClassFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="all">Semua Kelas</option>
                {availableSubClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>

              {/* Package Filter */}
              <select
                value={subExamFilter}
                onChange={(e) => setSubExamFilter(e.target.value)}
                className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold focus:ring-2 focus:ring-brand-500 focus:outline-none"
              >
                <option value="active">Paket Aktif ({activeExam.packageCode})</option>
                <option value="all">Semua Paket Ujian ({exams.length})</option>
              </select>
            </div>

            <div className="text-[11px] font-bold text-slate-500">
              Menampilkan <span className="text-slate-900 font-extrabold">{filteredSubmissions.length}</span> data nilai
            </div>
          </div>

          {/* Full Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <th className="py-3 px-3">No</th>
                  <th className="py-3 px-3">Siswa</th>
                  <th className="py-3 px-3">Kelas</th>
                  <th className="py-3 px-3">Paket Ujian</th>
                  <th className="py-3 px-3">Skor Akhir</th>
                  <th className="py-3 px-3">Status KKM</th>
                  <th className="py-3 px-3">Integritas / Pelanggaran</th>
                  <th className="py-3 px-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-400">
                      Belum ada lembar jawaban siswa yang cocok dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredSubmissions.map((sub, idx) => {
                    const subPkg = exams.find((e) => e.id === sub.examId) || activeExam;

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-3 font-semibold text-slate-400">{idx + 1}</td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-slate-800">{sub.studentName}</p>
                          <p className="text-[11px] text-slate-400 font-mono">{sub.studentId}</p>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600 font-medium">{sub.studentClass}</td>
                        <td className="py-3.5 px-3">
                          <span className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded font-mono font-bold text-[10px]">
                            {subPkg.packageCode}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-black text-sm text-slate-900">
                            {sub.scorePercentage}
                          </span>
                          <span className="text-[11px] text-slate-400">/100</span>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                              sub.isPassed
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border-rose-200'
                            }`}
                          >
                            {sub.isPassed ? 'Lulus' : 'Remedial'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          {sub.violationCount === 0 ? (
                            <span className="text-emerald-700 font-semibold flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5" />
                              Tertib (0)
                            </span>
                          ) : (
                            <span className="text-amber-700 font-semibold flex items-center gap-1">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {sub.violationCount} Peringatan
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => router.push(`/report/${sub.id}`)}
                              className="px-3 py-1.5 bg-brand-50 hover:bg-brand-100 text-brand-700 font-bold rounded-xl border border-brand-200 inline-flex items-center gap-1 text-[11px]"
                              title="Buka Rapor Pintar Siswa"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Rapor</span>
                            </button>

                            <button
                              onClick={() => handleDeleteSubmission(sub.id, sub.studentName)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                              title="Hapus Nilai Siswa Ini"
                            >
                              <Trash2 className="w-4 h-4" />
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
        </div>
      </div>

      {/* Cloud Sync & Backup Modal */}
      <CloudSyncModal
        isOpen={isCloudModalOpen}
        onClose={() => setIsCloudModalOpen(false)}
        onDataUpdated={() => {
          loadLocalState();
        }}
      />

      {/* PDF Question Import Modal */}
      <PDFQuestionImportModal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        onImport={handleImportQuestions}
      />

      {/* CSV Question Import Modal */}
      <QuestionImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportQuestions}
      />

      {/* Google Sheets Sync Modal */}
      <GoogleSheetsSyncModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        exam={activeExam}
        submissions={submissions}
        summary={summary}
      />
    </div>
  );
}
