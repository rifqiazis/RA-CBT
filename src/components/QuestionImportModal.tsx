'use client';

import React, { useState } from 'react';
import { UploadCloud, FileSpreadsheet, Download, Check, AlertCircle, X, Sparkles } from 'lucide-react';
import { Question } from '../lib/types';
import { parseCSVToQuestions } from '../lib/googleSheets';

interface QuestionImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (questions: Question[]) => void;
}

export const QuestionImportModal: React.FC<QuestionImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const [inputText, setInputText] = useState('');
  const [parsedQuestions, setParsedQuestions] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleParse = () => {
    try {
      setError(null);
      if (!inputText.trim()) {
        setError('Silakan masukkan atau tempel data soal CSV / tabel terlebih dahulu.');
        return;
      }

      // Check if user pasted JSON
      if (inputText.trim().startsWith('[') && inputText.trim().endsWith(']')) {
        const json = JSON.parse(inputText);
        if (Array.isArray(json)) {
          setParsedQuestions(json);
          return;
        }
      }

      // Otherwise parse as CSV/TSV
      const questions = parseCSVToQuestions(inputText);
      if (questions.length === 0) {
        setError(
          'Tidak dapat membaca format soal. Pastikan menggunakan format CSV/Tabel yang sesuai dengan template.'
        );
        return;
      }

      setParsedQuestions(questions);
    } catch (err: any) {
      setError(`Gagal memproses data: ${err.message}`);
    }
  };

  const handleDownloadTemplate = () => {
    const templateCSV = `No,ID Soal,Topik,Tingkat Kesukaran,Bobot,Teks Soal (KaTeX/Markdown),URL Gambar,Opsi A,Opsi B,Opsi C,Opsi D,Kunci Jawaban,Pembahasan
1,q1,Aljabar,Mudah,10,"Tentukan nilai $x$ dari $2x + 4 = 10$",,"$x = 3$","$x = 4$","$x = 2$","$x = 5$",A,"Pindahkan 4: $2x = 6$, maka $x = 3$"
2,q2,Geometri,Sedang,15,"Keliling persegi dengan panjang sisi $s = 8\\text{ cm}$ adalah...",,"$32\\text{ cm}$","$64\\text{ cm}$","$16\\text{ cm}$","$24\\text{ cm}$",A,"$K = 4 \\times s = 4 \\times 8 = 32\\text{ cm}$"`;

    const blob = new Blob([templateCSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'template_soal_eduguard_cbt.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleConfirmImport = () => {
    if (parsedQuestions.length > 0) {
      onImport(parsedQuestions);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl border border-slate-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-100 text-brand-700 rounded-2xl">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-800">Unggah Soal Massal (Mass Import)</h3>
              <p className="text-xs text-slate-500">
                Impor dari spreadsheet atau tempel data CSV/Google Sheets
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
        <div className="space-y-4 py-4 overflow-y-auto flex-1">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Tempel Format CSV / Tabel Spreadsheet
            </label>
            <button
              onClick={handleDownloadTemplate}
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 hover:underline"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Template CSV
            </button>
          </div>

          <textarea
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="No,ID Soal,Topik,Tingkat Kesukaran,Bobot,Teks Soal,URL Gambar,Opsi A,Opsi B,Opsi C,Opsi D,Kunci Jawaban,Pembahasan..."
            rows={7}
            className="w-full font-mono text-xs p-3.5 bg-slate-50 border border-slate-300 rounded-2xl focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />

          <button
            onClick={handleParse}
            className="py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition"
          >
            <Sparkles className="w-4 h-4 text-brand-400" />
            Pratinjau & Validasi Data ({parsedQuestions.length} Soal Terdeteksi)
          </button>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {parsedQuestions.length > 0 && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>Berhasil membaca {parsedQuestions.length} butir soal:</span>
              </div>
              <ul className="text-xs text-slate-700 max-h-36 overflow-y-auto divide-y divide-emerald-200/60">
                {parsedQuestions.map((q, idx) => (
                  <li key={q.id || idx} className="py-1.5 flex justify-between">
                    <span className="truncate max-w-sm">
                      <b>#{idx + 1}</b> ({q.topic}) {q.prompt}
                    </span>
                    <span className="font-semibold text-emerald-800">Kunci: {q.correctOptionId}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl"
          >
            Batal
          </button>
          <button
            onClick={handleConfirmImport}
            disabled={parsedQuestions.length === 0}
            className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-md transition flex items-center gap-2"
          >
            <Check className="w-4 h-4" />
            Tambahkan ke Paket Ujian
          </button>
        </div>
      </div>
    </div>
  );
};
