'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  Plus,
  Trash2,
  Sparkles,
  Eye,
  BookOpen,
  Image as ImageIcon,
  CheckCircle,
  Code,
  HelpCircle,
} from 'lucide-react';

import { Exam, Question, QuestionOption, DifficultyLevel } from '@/lib/types';
import { INITIAL_EXAM } from '@/lib/store';
import { KaTeXRenderer } from '@/components/KaTeXRenderer';

function QuestionEditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit');

  const [exam, setExam] = useState<Exam>(INITIAL_EXAM);
  const [topic, setTopic] = useState('Aljabar & Persamaan');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('Sedang');
  const [weight, setWeight] = useState<number>(15);
  const [prompt, setPrompt] = useState('Jika $2x + 6 = 18$, maka nilai $x$ adalah...');
  const [imageUrl, setImageUrl] = useState('');
  const [options, setOptions] = useState<QuestionOption[]>([
    { id: 'A', text: '$x = 6$' },
    { id: 'B', text: '$x = 5$' },
    { id: 'C', text: '$x = 7$' },
    { id: 'D', text: '$x = 4$' },
  ]);
  const [correctOptionId, setCorrectOptionId] = useState('A');
  const [explanation, setExplanation] = useState('Kurangkan 6: $2x = 12$, bagi 2: $x = 6$.');
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    const savedExam = localStorage.getItem('cbt_active_exam');
    let activeExam = INITIAL_EXAM;
    if (savedExam) {
      try {
        activeExam = JSON.parse(savedExam);
        setExam(activeExam);
      } catch (e) {}
    }

    if (editId) {
      const q = activeExam.questions.find((item) => item.id === editId);
      if (q) {
        setTopic(q.topic);
        setDifficulty(q.difficulty);
        setWeight(q.weight);
        setPrompt(q.prompt);
        setImageUrl(q.imageUrl || '');
        setOptions(q.options);
        setCorrectOptionId(q.correctOptionId);
        setExplanation(q.explanation);
      }
    }
  }, [editId]);

  const insertMathSnippet = (snippet: string) => {
    setPrompt((prev) => `${prev} ${snippet} `);
  };

  const handleOptionTextChange = (id: string, text: string) => {
    setOptions((prev) =>
      prev.map((opt) => (opt.id === id ? { ...opt, text } : opt))
    );
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();

    const newQuestion: Question = {
      id: editId || `q_${Date.now()}`,
      number: editId
        ? exam.questions.find((q) => q.id === editId)?.number || exam.questions.length
        : exam.questions.length + 1,
      topic,
      difficulty,
      weight,
      prompt,
      imageUrl: imageUrl.trim() || undefined,
      options,
      correctOptionId,
      explanation,
    };

    let updatedQuestions: Question[];
    if (editId) {
      updatedQuestions = exam.questions.map((q) =>
        q.id === editId ? newQuestion : q
      );
    } else {
      updatedQuestions = [...exam.questions, newQuestion];
    }

    const updatedExam: Exam = {
      ...exam,
      questions: updatedQuestions,
      updatedAt: new Date().toISOString(),
    };

    setExam(updatedExam);
    localStorage.setItem('cbt_active_exam', JSON.stringify(updatedExam));

    setSaveSuccess(true);
    setTimeout(() => {
      router.push('/teacher');
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Header */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.push('/teacher')}
            className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold border border-slate-200 shadow-sm flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Panel Guru</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-3 py-1.5 bg-brand-100 text-brand-800 rounded-full border border-brand-200">
              {editId ? 'Mode Edit Soal' : 'Mode Buat Soal Baru'}
            </span>
          </div>
        </div>

        <form onSubmit={handleSaveQuestion} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Form: Fields & Math Helper */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/90 shadow-md space-y-5">
            <h2 className="text-lg font-black text-slate-900 pb-3 border-b border-slate-100">
              {editId ? 'Ubah Rincian Butir Soal' : 'Tulis Butir Soal Baru'}
            </h2>

            {/* Metadata (Topic, Difficulty, Weight) */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Topik / Materi
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  placeholder="Contoh: Aljabar"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Tingkat Kesukaran
                </label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                >
                  <option value="Mudah">Mudah</option>
                  <option value="Sedang">Sedang</option>
                  <option value="Sulit">Sulit</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Bobot Skor (Poin)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={weight}
                  onChange={(e) => setWeight(parseInt(e.target.value, 10) || 10)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Math Formula Quick Inserter */}
            <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
              <span className="text-[11px] font-bold text-slate-600 block mb-2">
                Bantuan Simbol Cepat Matematika & Sains (KaTeX):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Pecahan', code: '$\\frac{a}{b}$' },
                  { label: 'Akar', code: '$\\sqrt{x}$' },
                  { label: 'Kuadrat', code: '$x^2$' },
                  { label: 'Pi', code: '$\\pi$' },
                  { label: 'Plus-Minus', code: '$\\pm$' },
                  { label: 'Kali', code: '$\\times$' },
                  { label: 'Kurang/Sama', code: '$\\le$' },
                  { label: 'Lebih/Sama', code: '$\\ge$' },
                  { label: 'Persamaan Blok', code: '$$3x + 5 = 20$$' },
                ].map((s, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => insertMathSnippet(s.code)}
                    className="px-2 py-1 bg-white hover:bg-slate-200 text-slate-800 rounded-lg text-[11px] font-mono border border-slate-300 transition"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt Textarea */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Teks Pertanyaan / Soal (Mendukung KaTeX & Markdown)
              </label>
              <textarea
                rows={4}
                required
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full text-xs p-3 font-mono bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                placeholder="Tulis soal di sini. Gunakan $...$ untuk rumus..."
              />
            </div>

            {/* Image URL (Optional) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                URL Gambar Pendukung (Opsional)
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                placeholder="https://example.com/gambar.png"
              />
            </div>

            {/* Options Builder */}
            <div className="space-y-2.5">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Opsi Pilihan Jawaban & Kunci Benar
              </label>
              {options.map((opt) => (
                <div
                  key={opt.id}
                  className={`p-2.5 rounded-2xl border flex items-center gap-2.5 ${
                    correctOptionId === opt.id
                      ? 'border-emerald-500 bg-emerald-50/50'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="correctOption"
                    checked={correctOptionId === opt.id}
                    onChange={() => setCorrectOptionId(opt.id)}
                    className="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span className="font-bold text-xs text-slate-700 w-4">{opt.id}.</span>
                  <input
                    type="text"
                    required
                    value={opt.text}
                    onChange={(e) => handleOptionTextChange(opt.id, e.target.value)}
                    className="flex-1 text-xs p-2 bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none font-mono"
                    placeholder={`Teks pilihan opsi ${opt.id}...`}
                  />
                  {correctOptionId === opt.id && (
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-600 text-white rounded-md">
                      KUNCI
                    </span>
                  )}
                </div>
              ))}
            </div>

            {/* Explanation */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Langkah Pembahasan Soal (Untuk Rapor Murid)
              </label>
              <textarea
                rows={3}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                className="w-full text-xs p-3 font-mono bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                placeholder="Jelaskan langkah pengerjaan..."
              />
            </div>

            {/* Save Button */}
            <button
              type="submit"
              className="w-full py-3.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-2xl text-xs transition shadow-md flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              <span>{saveSuccess ? 'Soal Tersimpan! Mengalihkan...' : 'Simpan & Perbarui Paket Soal'}</span>
            </button>
          </div>

          {/* Right Preview Card: Live Student View */}
          <div className="lg:col-span-5 space-y-4">
            <div className="sticky top-6 bg-white rounded-3xl p-6 border border-slate-200/90 shadow-md space-y-4">
              <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-xs">Live Pratinjau Tampilan Siswa</h4>
                  <p className="text-[10px] text-slate-500">Tampilan persis yang dilihat murid</p>
                </div>
              </div>

              {/* Rendered Prompt */}
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs leading-relaxed font-medium text-slate-800">
                <KaTeXRenderer content={prompt} />
              </div>

              {/* Rendered Options */}
              <div className="space-y-2">
                {options.map((opt) => (
                  <div
                    key={opt.id}
                    className="p-3 bg-white border border-slate-200 rounded-xl text-xs flex items-center gap-2.5"
                  >
                    <span className="w-6 h-6 rounded-lg bg-slate-100 font-bold text-slate-700 flex items-center justify-center shrink-0">
                      {opt.id}
                    </span>
                    <div className="font-medium text-slate-800 flex-1">
                      <KaTeXRenderer content={opt.text} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Rendered Explanation */}
              <div className="p-3.5 bg-brand-50 rounded-2xl border border-brand-200 text-xs space-y-1">
                <div className="font-bold text-brand-900 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-brand-700" />
                  <span>Pratinjau Pembahasan:</span>
                </div>
                <div className="text-slate-800">
                  <KaTeXRenderer content={explanation} />
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function QuestionEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <div className="p-6 bg-white rounded-2xl shadow-md text-sm font-bold text-slate-600">
            Memuat Editor Soal...
          </div>
        </div>
      }
    >
      <QuestionEditorContent />
    </Suspense>
  );
}
