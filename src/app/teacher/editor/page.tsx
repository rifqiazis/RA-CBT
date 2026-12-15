'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  Eye,
  FileEdit,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Save,
  Users,
} from 'lucide-react';
import type {
  DifficultyLevel,
  Exam,
  Question,
  QuestionAsset,
  QuestionOption,
  TeacherUser,
} from '@/lib/types';
import { INITIAL_EXAM, INITIAL_EXAMS } from '@/lib/store';
import { getAuthSession, logout } from '@/lib/auth';
import { pushToCloudDatabase } from '@/lib/cloudDb';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';
import { QuestionImageManager } from '@/components/QuestionImageManager';
import { QuestionAssetRenderer } from '@/components/QuestionAssetRenderer';
import {
  DashboardLayout,
  PageHeader,
  ToastNotification,
  type WorkspaceNavItem,
} from '@/components/ui';

const TEACHER_NAV: WorkspaceNavItem[] = [
  { href: '/teacher', label: 'Dashboard & Hasil', icon: LayoutDashboard, exact: true },
  { href: '/teacher/packages', label: 'Paket & Jadwal Ujian', icon: Layers },
  { href: '/teacher/editor', label: 'Editor Bank Soal', icon: FileEdit },
  { href: '/teacher/students', label: 'Data Siswa', icon: Users },
  { href: '/teacher/teachers', label: 'Staf & Pengawas', icon: GraduationCap },
];

const MATH_SNIPPETS = [
  { label: 'Pecahan', code: '$\\frac{a}{b}$' },
  { label: 'Akar', code: '$\\sqrt{x}$' },
  { label: 'Kuadrat', code: '$x^2$' },
  { label: 'Pi', code: '$\\pi$' },
  { label: 'Plus-Minus', code: '$\\pm$' },
  { label: 'Kali', code: '$\\times$' },
  { label: '≤', code: '$\\le$' },
  { label: '≥', code: '$\\ge$' },
  { label: 'Blok Rumus', code: '$$3x + 5 = 20$$' },
];

function QuestionEditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit');

  const [teacher, setTeacher] = useState<TeacherUser | null>(null);
  const [exam, setExam] = useState<Exam>(INITIAL_EXAM);
  const [questionId, setQuestionId] = useState<string>(editId || `q_${Date.now()}`);
  const [topic, setTopic] = useState('Aljabar & Persamaan');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Sedang');
  const [weight, setWeight] = useState<number>(15);
  const [prompt, setPrompt] = useState('Jika $2x + 6 = 18$, maka nilai $x$ adalah...');
  const [legacyImageUrl, setLegacyImageUrl] = useState('');
  const [assets, setAssets] = useState<QuestionAsset[]>([]);
  const [options, setOptions] = useState<QuestionOption[]>([
    { id: 'A', text: '$x = 6$' },
    { id: 'B', text: '$x = 5$' },
    { id: 'C', text: '$x = 7$' },
    { id: 'D', text: '$x = 4$' },
  ]);
  const [correctOptionId, setCorrectOptionId] = useState('A');
  const [explanation, setExplanation] = useState(
    'Kurangkan 6 di kedua ruas: $2x = 12$, lalu bagi 2 sehingga diperoleh $x = 6$.'
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    const session = getAuthSession();
    if (session && session.user.role !== 'murid') {
      setTeacher(session.user as TeacherUser);
    }

    const savedExam = localStorage.getItem('cbt_active_exam');
    let activeExam = INITIAL_EXAM;
    if (savedExam) {
      try {
        activeExam = JSON.parse(savedExam);
        setExam(activeExam);
      } catch {}
    }

    if (editId) {
      setQuestionId(editId);
      const q = activeExam.questions.find((item) => item.id === editId);
      if (q) {
        setTopic(q.topic);
        setDifficulty(q.difficulty);
        setWeight(q.weight);
        setPrompt(q.prompt);
        setLegacyImageUrl(q.imageUrl || '');
        setAssets(q.assets || []);
        setOptions(q.options);
        setCorrectOptionId(q.correctOptionId);
        setExplanation(q.explanation);
      }
    }
  }, [editId]);

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();

    const newQuestion: Question = {
      id: questionId,
      number: editId
        ? exam.questions.find((q) => q.id === editId)?.number || exam.questions.length
        : exam.questions.length + 1,
      topic: topic.trim(),
      difficulty,
      weight,
      prompt,
      imageUrl: legacyImageUrl.trim() || undefined,
      assets,
      options: options.map((opt) => ({
        ...opt,
        assetIds: assets
          .filter((a) => a.placement === 'option' && a.optionId === opt.id)
          .map((a) => a.id),
      })),
      correctOptionId,
      explanation,
    };

    const updatedQuestions = editId
      ? exam.questions.map((q) => (q.id === editId ? newQuestion : q))
      : [...exam.questions, newQuestion];

    const updatedExam: Exam = {
      ...exam,
      questions: updatedQuestions,
      updatedAt: new Date().toISOString(),
    };

    setExam(updatedExam);
    localStorage.setItem('cbt_active_exam', JSON.stringify(updatedExam));

    // Update master packages array in localStorage as well
    let allPkgs: Exam[] = INITIAL_EXAMS;
    const rawAll = localStorage.getItem('cbt_all_exam_packages');
    if (rawAll) {
      try {
        const parsed = JSON.parse(rawAll);
        if (Array.isArray(parsed) && parsed.length > 0) allPkgs = parsed;
      } catch {}
    }
    const nextPkgs = allPkgs.some((p) => p.id === updatedExam.id)
      ? allPkgs.map((p) => (p.id === updatedExam.id ? updatedExam : p))
      : [updatedExam, ...allPkgs];
    localStorage.setItem('cbt_all_exam_packages', JSON.stringify(nextPkgs));

    // Sync updated exam to server runtime store so offline packages include new images
    await fetch('/api/exams', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(teacher
          ? {
              'x-cbt-actor-id': teacher.id,
              'x-cbt-actor-username': teacher.username,
              'x-cbt-actor-role': teacher.role,
            }
          : {}),
      },
      body: JSON.stringify(updatedExam),
    }).catch(() => {});

    pushToCloudDatabase().catch(() => {});

    setToastMsg('Butir soal beserta lampiran gambar berhasil disimpan.');
    setTimeout(() => {
      router.push('/teacher');
    }, 900);
  };

  return (
    <DashboardLayout
      workspaceLabel="Teacher Workspace"
      workspaceTitle="Editor Bank Soal & Media"
      schoolOrOrgName={teacher?.schoolName || 'SMP Negeri 1 Nusantara'}
      activePath="/teacher/editor"
      navItems={TEACHER_NAV}
      breadcrumbs={[
        { label: 'Teacher', href: '/teacher' },
        { label: editId ? 'Edit Butir Soal' : 'Buat Soal Baru' },
      ]}
      userDisplayName={teacher?.name || 'Pengajar RA-CBT'}
      userSubtext={teacher?.subject || 'Guru Mata Pelajaran'}
      onLogout={() => {
        logout();
        router.push('/');
      }}
    >
      <PageHeader
        eyebrow={`Paket Aktif: ${exam.packageCode}`}
        title={editId ? 'Edit Rincian Butir Soal' : 'Tulis Butir Soal Baru'}
        description="Susun pertanyaan dengan rumus KaTeX, lampiran multi-gambar di batang soal maupun pilihan jawaban, serta pembahasan terstruktur."
        actions={
          <button
            type="button"
            onClick={() => router.push('/teacher')}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke Panel Guru</span>
          </button>
        }
      />

      {toastMsg && (
        <div className="mb-5">
          <ToastNotification message={toastMsg} onDismiss={() => setToastMsg(null)} />
        </div>
      )}

      <form
        onSubmit={handleSaveQuestion}
        className="grid grid-cols-1 gap-6 xl:grid-cols-12"
      >
        {/* Left 7 Cols: Authoring Form */}
        <div className="space-y-5 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7 xl:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Topik Kompetensi
              </label>
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Tingkat Kesukaran
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              >
                <option value="Mudah">Mudah</option>
                <option value="Sedang">Sedang</option>
                <option value="Sulit">Sulit</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                Bobot Poin
              </label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={weight}
                onChange={(e) => setWeight(Number.parseInt(e.target.value, 10) || 10)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          {/* KaTeX Quick Toolbar */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <span className="mb-2 block text-[11px] font-bold text-slate-600">
              Sisipkan Cepat Simbol Matematika &amp; Sains (KaTeX):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {MATH_SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setPrompt((prev) => `${prev} ${s.code} `)}
                  className="min-h-[32px] rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 transition hover:bg-slate-100"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Prompt */}
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Batang Pertanyaan (Mendukung KaTeX &amp; Blok Kode)
            </label>
            <textarea
              rows={4}
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>

          {/* Multi-Image Asset Manager (Supabase Storage `question-assets`) */}
          <QuestionImageManager
            questionId={questionId}
            options={options}
            assets={assets}
            actor={teacher}
            onChange={setAssets}
          />

          {/* Backward-compatible external URL field */}
          <details className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs">
            <summary className="cursor-pointer font-bold text-slate-600">
              Kompatibilitas Mundur: URL Gambar Eksternal Lama (Opsional)
            </summary>
            <div className="mt-2.5">
              <input
                type="url"
                value={legacyImageUrl}
                onChange={(e) => setLegacyImageUrl(e.target.value)}
                placeholder="https://..."
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800"
              />
            </div>
          </details>

          {/* Answer Options & Answer Key */}
          <div className="space-y-2.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Opsi Pilihan Jawaban &amp; Kunci Jawaban Server
            </label>
            {options.map((opt) => {
              const isKey = correctOptionId === opt.id;
              const optAssetsCount = assets.filter(
                (a) => a.placement === 'option' && a.optionId === opt.id
              ).length;
              return (
                <div
                  key={opt.id}
                  className={`flex flex-wrap items-center gap-2.5 rounded-2xl border p-3 transition ${
                    isKey
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="radio"
                      name="correctOption"
                      checked={isKey}
                      onChange={() => setCorrectOptionId(opt.id)}
                      className="h-4 w-4 text-emerald-600"
                    />
                    <span className="w-5 text-xs font-black text-slate-800">
                      {opt.id}.
                    </span>
                  </label>

                  <input
                    type="text"
                    required
                    value={opt.text}
                    onChange={(e) =>
                      setOptions((prev) =>
                        prev.map((o) =>
                          o.id === opt.id ? { ...o, text: e.target.value } : o
                        )
                      )
                    }
                    placeholder={`Teks pilihan ${opt.id}...`}
                    className="min-h-[40px] min-w-[160px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
                  />

                  {optAssetsCount > 0 && (
                    <span className="rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                      {optAssetsCount} gambar
                    </span>
                  )}

                  {isKey && (
                    <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      KUNCI SERVER
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Step-by-step Explanation */}
          <div>
            <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
              Pembahasan Langkah-demi-Langkah (Dirilis Terkontrol di Rapor Pintar)
            </label>
            <textarea
              rows={3}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 sm:text-sm"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Butir Soal &amp; Lampiran Media</span>
          </button>
        </div>

        {/* Right 5 Cols: Live Student Preview */}
        <div className="xl:col-span-5">
          <div className="sticky top-20 space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                <Eye className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-xs font-extrabold text-slate-900">
                  Pratinjau Layar Siswa (Tanpa Kunci Jawaban)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Menampilkan posisi gambar atas, sisipan, bawah, dan opsi jawaban.
                </p>
              </div>
            </div>

            <QuestionAssetRenderer
              assets={assets}
              placementFilter="above_prompt"
            />

            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs font-medium leading-relaxed text-slate-800 sm:text-sm">
              <KaTeXRenderer content={prompt} />
            </div>

            <QuestionAssetRenderer
              assets={assets}
              legacyImageUrl={legacyImageUrl}
              placementFilter={['inline_prompt', 'below_prompt']}
            />

            <div className="space-y-2.5">
              {options.map((opt) => (
                <div
                  key={opt.id}
                  className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-bold text-slate-700">
                      {opt.id}
                    </span>
                    <div className="min-w-0 flex-1 font-medium text-slate-800">
                      <KaTeXRenderer content={opt.text} />
                    </div>
                  </div>
                  <QuestionAssetRenderer assets={assets} optionId={opt.id} />
                </div>
              ))}
            </div>

            <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-sky-950">
                <BookOpen className="h-3.5 w-3.5 text-sky-700" />
                <span>Pratinjau Pembahasan (Khusus Setelah Rilis Guru):</span>
              </div>
              <div className="mt-1.5 text-slate-800">
                <KaTeXRenderer content={explanation} />
              </div>
            </div>
          </div>
        </div>
      </form>
    </DashboardLayout>
  );
}

export default function QuestionEditorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <QuestionEditorContent />
    </Suspense>
  );
}
