'use client';

import React, { useState } from 'react';
import {
  FileSpreadsheet,
  RefreshCw,
  CheckCircle2,
  ExternalLink,
  Download,
  X,
  Database,
  Layers,
  Sparkles,
} from 'lucide-react';
import { Exam, StudentSubmission, ExamPsychometricSummary } from '../lib/types';
import {
  formatQuestionsForSheet,
  formatSubmissionsForSheet,
  formatItemAnalysisForSheet,
  syncExamToGoogleSheets,
} from '../lib/googleSheets';

interface GoogleSheetsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  exam: Exam;
  submissions: StudentSubmission[];
  summary: ExamPsychometricSummary;
}

export const GoogleSheetsSyncModal: React.FC<GoogleSheetsSyncModalProps> = ({
  isOpen,
  onClose,
  exam,
  submissions,
  summary,
}) => {
  const [webhookUrl, setWebhookUrl] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    success: boolean;
    message: string;
    rowsSynced?: number;
  } | null>(null);

  if (!isOpen) return null;

  const handleSync = async () => {
    setIsSyncing(true);
    setSyncResult(null);
    try {
      const res = await syncExamToGoogleSheets(exam, submissions, summary, webhookUrl);
      setSyncResult(res);
    } catch (err: any) {
      setSyncResult({
        success: false,
        message: err.message || 'Gagal menyinkronkan data.',
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const exportTableAsCSV = (data: (string | number)[][], filename: string) => {
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      data
        .map((row) =>
          row
            .map((cell) => {
              const str = String(cell).replace(/"/g, '""');
              return `"${str}"`;
            })
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-2xl">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Sinkronisasi Google Sheets API</h3>
              <p className="text-xs text-slate-500">
                Hubungkan soal, hasil pengerjaan real-time, dan tab analisis evaluasi
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-4 py-4 overflow-y-auto flex-1 text-xs">
          {/* Sheets Structure Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                <Layers className="w-4 h-4 text-brand-600" />
                <span>Tab 1: Daftar Soal</span>
              </div>
              <p className="text-slate-500 text-[11px]">
                {exam.questions.length} Butir soal, KaTeX, opsi, dan kunci jawaban.
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                <Database className="w-4 h-4 text-emerald-600" />
                <span>Tab 2: Hasil Ujian</span>
              </div>
              <p className="text-slate-500 text-[11px]">
                {submissions.length} Baris jawaban, timestamp, dan skor per topik.
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
              <div className="flex items-center gap-1.5 font-bold text-slate-800 mb-1">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>Tab 3: Analisis Butir</span>
              </div>
              <p className="text-slate-500 text-[11px]">
                {summary.items.length} Indeks kesukaran (P), daya beda (D), & pengecoh.
              </p>
            </div>
          </div>

          {/* Webhook Configuration */}
          <div className="p-4 bg-slate-50/80 rounded-2xl border border-slate-200 space-y-2">
            <label className="font-bold text-slate-700 block">
              Google Apps Script Webhook URL (Opsional / Siap Pakai)
            </label>
            <input
              type="text"
              placeholder="https://script.google.com/macros/s/.../exec (Kosongkan untuk Simulator Mode)"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
              className="w-full text-xs p-3 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              Sistem akan mengirimkan payload 3-Sheet terstruktur secara real-time ke spreadsheet Anda.
            </p>
          </div>

          {/* Sync Trigger Action */}
          <button
            onClick={handleSync}
            disabled={isSyncing}
            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl transition shadow-md flex items-center justify-center gap-2"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Menyinkronkan ke Google Sheets...' : 'Sinkronkan Semua Data Sekarang (Real-Time)'}
          </button>

          {syncResult && (
            <div
              className={`p-4 rounded-2xl border flex items-start gap-2.5 ${
                syncResult.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <CheckCircle2
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  syncResult.success ? 'text-emerald-600' : 'text-rose-600'
                }`}
              />
              <div>
                <p className="font-bold">{syncResult.success ? 'Sinkronisasi Berhasil!' : 'Terjadi Kesalahan'}</p>
                <p className="text-xs mt-0.5 opacity-90">{syncResult.message}</p>
              </div>
            </div>
          )}

          {/* Offline CSV Exporters */}
          <div className="pt-2">
            <p className="font-bold text-slate-700 mb-2">Unduh Rekap CSV Langsung (Offline Backup):</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => exportTableAsCSV(formatQuestionsForSheet(exam), 'daftar_soal')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-brand-600" />
                CSV Daftar Soal
              </button>
              <button
                onClick={() => exportTableAsCSV(formatSubmissionsForSheet(submissions, exam), 'hasil_ujian')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                CSV Hasil Ujian Siswa
              </button>
              <button
                onClick={() => exportTableAsCSV(formatItemAnalysisForSheet(summary), 'analisis_butir_soal')}
                className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-amber-600" />
                CSV Analisis Butir Soal
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl text-xs"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
