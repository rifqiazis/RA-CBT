'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  AlertTriangle,
  BarChart3,
  FileSpreadsheet,
  Filter,
  Sparkles,
  Users,
} from 'lucide-react';

import type { Exam, ExamPsychometricSummary, StudentSubmission } from '@/lib/types';
import { INITIAL_EXAM, INITIAL_SUBMISSIONS } from '@/lib/store';
import { analyzeExamPsychometrics } from '@/lib/analytics';
import { DistractorChart } from '@/components/DistractorChart';
import { GoogleSheetsSyncModal } from '@/components/GoogleSheetsSyncModal';
import { TeacherWorkspaceShell } from '@/components/teacher/TeacherWorkspaceShell';
import { PageHeader, StatCard, StatusBadge } from '@/components/ui';

type ItemFilterKey = 'semua' | 'peringatan' | 'sulit' | 'jelek';

export default function PsychometricAnalyticsPage() {
  const params = useParams();
  const examId = params?.id as string;

  const [exam, setExam] = useState<Exam>(INITIAL_EXAM);
  const [submissions, setSubmissions] = useState<StudentSubmission[]>(INITIAL_SUBMISSIONS);
  const [selectedFilter, setSelectedFilter] = useState<ItemFilterKey>('semua');
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);

  useEffect(() => {
    const savedAll = localStorage.getItem('cbt_all_exam_packages');
    if (savedAll && examId) {
      try {
        const pkgs: Exam[] = JSON.parse(savedAll);
        const matched = pkgs.find((p) => p.id === examId);
        if (matched) {
          setExam(matched);
        }
      } catch {}
    }

    const savedExam = localStorage.getItem('cbt_active_exam');
    if (savedExam) {
      try {
        const parsed: Exam = JSON.parse(savedExam);
        if (!examId || parsed.id === examId) {
          setExam(parsed);
        }
      } catch {}
    }

    const savedSubs = localStorage.getItem('cbt_all_submissions');
    if (savedSubs) {
      try {
        const parsed = JSON.parse(savedSubs);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSubmissions(parsed);
        }
      } catch {}
    }
  }, [examId]);

  const summary: ExamPsychometricSummary = useMemo(() => {
    return analyzeExamPsychometrics(exam, submissions);
  }, [exam, submissions]);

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
    <TeacherWorkspaceShell
      activePath="/teacher"
      workspaceTitle="Analisis Psikometrik Butir Soal"
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: `Psikometrik ${exam.packageCode}` },
      ]}
    >
      <div className="space-y-6">
        <PageHeader
          eyebrow={`Classical Test Theory · ${exam.packageCode}`}
          title="Analisis Evaluasi Butir Soal"
          description="Kalkulasi otomatis Indeks Kesukaran (P), Daya Pembeda (D), dan efektivitas opsi pengecoh berdasarkan respons peserta."
          badges={<StatusBadge tone="info" label={exam.subject} />}
          actions={
            <button
              type="button"
              onClick={() => setIsSheetsModalOpen(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Ekspor ke Google Sheets</span>
            </button>
          }
        />

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Sampel Analisis"
            value={`${summary.totalSubmissions} Siswa`}
            description={`${summary.items.length} butir soal dianalisis`}
            icon={Users}
            tone="navy"
          />
          <StatCard
            label="Distribusi Kesukaran"
            value={`${summary.difficultyDistribution.sedang} Ideal`}
            description={`${summary.difficultyDistribution.mudah} Mudah · ${summary.difficultyDistribution.sulit} Sulit`}
            icon={BarChart3}
            tone="sky"
          />
          <StatCard
            label="Daya Pembeda Baik"
            value={
              summary.discriminationDistribution.sangatBaik +
              summary.discriminationDistribution.baik
            }
            description={`${summary.discriminationDistribution.jelek} butir perlu revisi`}
            tone="emerald"
          />
          <StatCard
            label="Peringatan Pengecoh"
            value={`${summary.alertsCount} Isu`}
            description="Opsi 0% terpilih atau mengecoh kelompok atas"
            icon={AlertTriangle}
            tone="amber"
          />
        </section>

        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-sm sm:p-6">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-sky-400">
            <Sparkles className="h-4 w-4" />
            <span>Panduan Interpretasi Psikometrik CBT</span>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs text-slate-300 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <p className="mb-1 font-bold text-white">1. Indeks Kesukaran (P)</p>
              <p className="leading-relaxed text-slate-400">
                P ≥ 0.70 (Mudah), 0.30–0.70 (Sedang/Ideal), &lt; 0.30 (Sulit). Nilai ideal
                mendekati 0.50.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <p className="mb-1 font-bold text-white">2. Daya Pembeda (D)</p>
              <p className="leading-relaxed text-slate-400">
                Membandingkan 27% kelompok skor atas vs 27% kelompok bawah. D ≥ 0.30
                menandakan butir soal bermutu baik.
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5">
              <p className="mb-1 font-bold text-white">3. Efektivitas Pengecoh</p>
              <p className="leading-relaxed text-slate-400">
                Opsi pengecoh efektif dipilih minimal 5% peserta dan tidak lebih banyak
                dipilih oleh kelompok atas dibanding kunci.
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <span className="text-xs font-bold text-slate-700">Filter Butir Soal:</span>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {(
              [
                { id: 'semua', label: `Semua Soal (${summary.items.length})` },
                { id: 'peringatan', label: `Perlu Perhatian (${summary.alertsCount})` },
                {
                  id: 'sulit',
                  label: `Soal Sulit (${summary.difficultyDistribution.sulit})`,
                },
                {
                  id: 'jelek',
                  label: `Daya Beda Jelek (${summary.discriminationDistribution.jelek})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFilter(f.id)}
                className={`min-h-[36px] rounded-xl px-3.5 py-1.5 font-bold transition ${
                  selectedFilter === f.id
                    ? 'bg-slate-950 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {filteredItems.map((item) => (
            <DistractorChart key={item.questionId} item={item} />
          ))}
        </div>
      </div>

      <GoogleSheetsSyncModal
        isOpen={isSheetsModalOpen}
        onClose={() => setIsSheetsModalOpen(false)}
        exam={exam}
        submissions={submissions}
        summary={summary}
      />
    </TeacherWorkspaceShell>
  );
}
