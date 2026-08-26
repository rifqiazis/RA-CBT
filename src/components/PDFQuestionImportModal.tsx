'use client';

import React, { useState } from 'react';
import {
  FileText,
  UploadCloud,
  Sparkles,
  CheckCircle,
  AlertCircle,
  X,
  RefreshCw,
  Plus,
  BookOpen,
} from 'lucide-react';
import { Question } from '../lib/types';
import { extractTextFromPDFFile, parseExamTextToQuestions } from '../lib/pdfParser';
import { KaTeXRenderer } from './KaTeXRenderer';

interface PDFQuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (questions: Question[]) => void;
}

export const PDFQuestionImportModal: React.FC<PDFQuestionImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [extractedText, setExtractedText] = useState<string>('');
  const [defaultTopic, setDefaultTopic] = useState<string>('Materi Ujian');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [parsedQuestions, setParsedQuestions] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setIsExtracting(true);
    setError(null);

    try {
      const text = await extractTextFromPDFFile(selectedFile);
      setExtractedText(text);

      const detected = parseExamTextToQuestions(text, defaultTopic);
      setParsedQuestions(detected);
    } catch (err: any) {
      setError(`Gagal membaca file PDF: ${err.message}`);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleReparse = () => {
    if (!extractedText.trim()) return;
    const detected = parseExamTextToQuestions(extractedText, defaultTopic);
    setParsedQuestions(detected);
  };

  const handleConfirmImport = () => {
    if (parsedQuestions.length === 0) return;
    onImport(parsedQuestions);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-4xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-rose-100 text-rose-700 rounded-2xl">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <span>Impor Butir Soal dari Dokumen PDF</span>
                <span className="px-2.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold rounded-full">
                  Fitur Baru RA-CBT
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Ekstraksi teks otomatis & pengenalan cerdas nomor soal, opsi pilihan A-D, dan kunci jawaban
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

        {/* Content Body */}
        <div className="space-y-4 py-4 overflow-y-auto flex-1">
          {/* File Upload Box */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label className="border-2 border-dashed border-slate-300 hover:border-brand-500 bg-slate-50/70 hover:bg-brand-50/30 rounded-2xl p-5 flex flex-col items-center justify-center cursor-pointer transition text-center">
                <UploadCloud className="w-8 h-8 text-brand-600 mb-2" />
                <span className="text-xs font-bold text-slate-800">
                  {file ? file.name : 'Klik untuk Pilih File PDF Soal Ujian (atau Drag & Drop)'}
                </span>
                <span className="text-[11px] text-slate-400 mt-1">
                  Format naskah ujian sekolah standar (.pdf)
                </span>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="md:col-span-4 bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Topik / Mata Pelajaran
                </label>
                <input
                  type="text"
                  value={defaultTopic}
                  onChange={(e) => setDefaultTopic(e.target.value)}
                  className="w-full text-xs p-2 bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
                  placeholder="Contoh: Matematika"
                />
              </div>

              <button
                type="button"
                onClick={handleReparse}
                disabled={!extractedText || isExtracting}
                className="mt-2 w-full py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isExtracting ? 'animate-spin' : ''}`} />
                <span>Analisis Ulang Teks</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Text Editor & Preview Tabs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Left: Extracted Text */}
            <div className="lg:col-span-5 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Teks Hasil Ekstraksi PDF
                </label>
                <span className="text-[10px] text-slate-400">Bisa diedit manual</span>
              </div>
              <textarea
                rows={10}
                value={extractedText}
                onChange={(e) => setExtractedText(e.target.value)}
                placeholder="Teks dari file PDF akan muncul di sini. Anda juga bisa menempel teks soal naskah ujian langsung..."
                className="w-full font-mono text-[11px] p-3 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none leading-relaxed"
              />
            </div>

            {/* Right: Detected Parsed Questions */}
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Hasil Pengenalan Soal ({parsedQuestions.length} Butir)
                </label>
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Auto-Structured
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                {parsedQuestions.length === 0 ? (
                  <div className="p-8 bg-slate-50 rounded-2xl border border-slate-200 text-center text-slate-400 text-xs">
                    Belum ada soal terdeteksi. Silakan pilih file PDF di atas.
                  </div>
                ) : (
                  parsedQuestions.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      className="p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/80 text-xs space-y-2 transition"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 bg-slate-900 text-white rounded-lg font-bold text-[11px]">
                            #{idx + 1}
                          </span>
                          <span className="font-semibold text-slate-700">{q.topic}</span>
                        </div>
                        <span className="text-[11px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-md">
                          Kunci: {q.correctOptionId}
                        </span>
                      </div>

                      <div className="text-slate-800 font-medium leading-relaxed">
                        <KaTeXRenderer content={q.prompt} />
                      </div>

                      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
                        {q.options.map((opt) => (
                          <div
                            key={opt.id}
                            className={`p-1.5 rounded-lg border flex items-center gap-1.5 ${
                              opt.id === q.correctOptionId
                                ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <span className="w-4 h-4 rounded bg-slate-100 text-slate-700 font-bold flex items-center justify-center text-[10px]">
                              {opt.id}
                            </span>
                            <span className="truncate">{opt.text}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
          <p className="text-xs text-slate-500">
            {parsedQuestions.length > 0
              ? `Siap mengimpor ${parsedQuestions.length} butir soal ke dalam paket ujian.`
              : 'Pilih file PDF untuk memulai.'}
          </p>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl"
            >
              Batal
            </button>
            <button
              onClick={handleConfirmImport}
              disabled={parsedQuestions.length === 0}
              className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Impor {parsedQuestions.length} Soal ke Paket</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
