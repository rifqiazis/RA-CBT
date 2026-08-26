'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  BarChart3,
  ArrowLeft,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  PieChart,
  Layers,
  Filter,
  Download,
  Share2,
} from 'lucide-react';

import { Exam, StudentSubmission, ExamPsychometricSummary } from '@/lib/types';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { analyzeExamPsychometrics } from '@/lib/analytics';
import { formatItemAnalysisForSheet } from '@/lib/googleSheets';
import { DistractorChart } from '@/components/DistractorChart';
import { GoogleSheetsSyncModal } from '@/components/GoogleSheetsSyncModal';

export default function PsychometricAnalyticsPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  const [exam, setExam] = useState<Exam>(INITIAL_EXAM);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);
  const [selectedFilter, setSelectedFilter] = useState<'semua' | 'peringatan' | 'sulit' | 'jelek'>('semua');
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);

  useEffect(() => {
    const savedExam = localStorage.getItem('cbt_active_exam');
    if (savedExam) {
      try {
        setExam(JSON.parse(savedExam));
      } catch (e) {}
    }

    const savedSubs = localStorage.getItem('cbt_all_submissions');
    if (savedSubs) {
      try {
        const parsed = JSON.parse(savedSubs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSubmissions(parsed);
        }
      } catch (e) {}
    }
  }, []);

  const summary: ExamPsychometricSummary = useMemo(() => {
    return analyzeExamPsychometrics(exam, submissions);
  }, [exam, submissions]);

  // Filter items
  const filteredItems = useMemo(() => {
    if (selectedFilter === 'peringatan') {
      return summary.items.filter((it) => it.distractorAlerts.length > 0);
    }
    if (selectedFilter === 'sulit') {
      return summary.items.filter((it) => it.difficultyLabel === 'Sulit');
    }
    if (selectedFilter === 'jelek') {
      return summary.items.filter((it) => it.discriminationLabel === 'Jelek / Perlu Revisi');
    }
    return summary.items;
  }, [summary, selectedFilter]);

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => router.push('/teacher')}
              className="p-2.5 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl border border-slate-200 shadow-sm transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-11 h-11 bg-brand-600 text-white rounded-2xl flex items-center justify-center shadow-md shadow-brand-500/20">
              <BarChart3 className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Analisis Evaluasi Butir Soal (Psychometrics)
              </h1>
              <p className="text-xs text-slate-500">
                Kalkulasi otomatis Indeks Kesukaran (P), Daya Pembeda (D), dan Efektivitas Pengecoh
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsSheetsModalOpen(true)}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition shadow-md flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Sinkron ke Tab Google Sheets Baru</span>
            </button>
          </div>
        </div>

        {/* Global Evaluation Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Sampel Analisis
            </div>
            <div className="text-3xl font-black text-slate-900 mt-1">
              {summary.totalSubmissions} Siswa
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              {summary.items.length} Butir Soal Dianalisis
            </p>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Distribusi Kesukaran
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-black">
                {summary.difficultyDistribution.mudah} Mudah
              </span>
              <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-xl text-xs font-black">
                {summary.difficultyDistribution.sedang} Sedang
              </span>
              <span className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-xl text-xs font-black">
                {summary.difficultyDistribution.sulit} Sulit
              </span>
            </div>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Daya Pembeda
            </div>
            <div className="flex items-center gap-2 mt-2">
              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-black">
                {summary.discriminationDistribution.sangatBaik + summary.discriminationDistribution.baik} Baik
              </span>
              <span className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-xl text-xs font-black">
                {summary.discriminationDistribution.jelek} Revisi
              </span>
            </div>
          </div>

          <div className="p-5 bg-white rounded-3xl border border-slate-200/90 shadow-sm">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Peringatan Pengecoh
            </div>
            <div className="text-3xl font-black text-amber-600 mt-1">
              {summary.alertsCount} Isu
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              0% Terpilih / Ambigu
            </p>
          </div>
        </div>

        {/* Methodology Educational Guide */}
        <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-7 shadow-xl space-y-3">
          <div className="flex items-center gap-2 text-brand-400 text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-4 h-4" />
            <span>Dasar Teori Psikometrik CBT (Classical Test Theory)</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs text-slate-300">
            <div className="p-3 bg-slate-800/80 rounded-2xl border border-slate-700">
              <p className="font-bold text-white mb-1">1. Indeks Kesukaran (P)</p>
              <p className="text-slate-400 leading-relaxed">
                P $\ge 0.70$ (Mudah), $0.30 - 0.70$ (Sedang/Ideal), &lt; $0.30$ (Sulit). Soal ideal memiliki nilai P mendekati 0.50.
              </p>
            </div>

            <div className="p-3 bg-slate-800/80 rounded-2xl border border-slate-700">
              <p className="font-bold text-white mb-1">2. Daya Pembeda (D)</p>
              <p className="text-slate-400 leading-relaxed">
                Membandingkan $27\%$ siswa peringkat atas vs $27\%$ siswa peringkat bawah. Nilai $D \ge 0.30$ menandakan soal bermutu baik.
              </p>
            </div>

            <div className="p-3 bg-slate-800/80 rounded-2xl border border-slate-700">
              <p className="font-bold text-white mb-1">3. Efektivitas Pengecoh</p>
              <p className="text-slate-400 leading-relaxed">
                Pengecoh yang baik dipilih minimal $5\%$ peserta. Pengecoh yang dipilih lebih banyak oleh kelompok atas perlu direvisi.
              </p>
            </div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-3xl border border-slate-200/90 shadow-sm">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-slate-500" />
            <span className="text-xs font-bold text-slate-700">Filter Butir Soal:</span>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { id: 'semua', label: `Semua Soal (${summary.items.length})` },
              { id: 'peringatan', label: `Perlu Perhatian (${summary.alertsCount})` },
              { id: 'sulit', label: `Soal Sulit (${summary.difficultyDistribution.sulit})` },
              { id: 'jelek', label: `Daya Beda Jelek (${summary.discriminationDistribution.jelek})` },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setSelectedFilter(f.id as any)}
                className={`px-3.5 py-1.5 rounded-xl font-bold transition ${
                  selectedFilter === f.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Item-by-Item Evaluation Cards */}
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <DistractorChart key={item.questionId} item={item} />
          ))}
        </div>
      </div>

      {/* Google Sheets Sync Modal */}
      <GoogleSheetsSyncModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        exam={exam}
        submissions={submissions}
        summary={summary}
      />
    </div>
  );
}
