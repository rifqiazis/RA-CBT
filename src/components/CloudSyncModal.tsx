'use client';

import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CloudUpload,
  CloudDownload,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Upload,
  X,
  RefreshCw,
  Sparkles,
  Database,
} from 'lucide-react';
import { fetchFromCloudDatabase, pushToCloudDatabase } from '@/lib/cloudDb';

interface CloudSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDataUpdated?: () => void;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  isOpen,
  onClose,
  onDataUpdated,
}) => {
  const [cloudUrl, setCloudUrl] = useState('');
  const [isPushing, setIsPushing] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    success: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('cbt_cloud_db_url');
      if (saved) setCloudUrl(saved);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSaveUrl = () => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('cbt_cloud_db_url', cloudUrl.trim());
      setStatusMessage({
        success: true,
        text: 'URL Cloud Database berhasil disimpan di browser Anda.',
      });
    }
  };

  const handlePush = async () => {
    setIsPushing(true);
    setStatusMessage(null);
    handleSaveUrl();

    const res = await pushToCloudDatabase(cloudUrl.trim());
    setStatusMessage({
      success: res.success,
      text: res.message,
    });
    setIsPushing(false);
    if (res.success && onDataUpdated) onDataUpdated();
  };

  const handleFetch = async () => {
    setIsFetching(true);
    setStatusMessage(null);
    handleSaveUrl();

    const data = await fetchFromCloudDatabase();
    if (data) {
      setStatusMessage({
        success: true,
        text: `Berhasil menarik ${data.exams?.length || 0} paket soal dan ${data.students?.length || 0} data siswa dari Cloud!`,
      });
      if (onDataUpdated) onDataUpdated();
    } else {
      setStatusMessage({
        success: false,
        text: 'Gagal menarik data dari Cloud. Pastikan URL Google Apps Script sudah benar dan hak akses disetel ke "Anyone".',
      });
    }
    setIsFetching(false);
  };

  const handleExportBackup = () => {
    const backup = {
      exams: JSON.parse(localStorage.getItem('cbt_all_exam_packages') || '[]'),
      students: JSON.parse(localStorage.getItem('cbt_master_students') || '[]'),
      submissions: JSON.parse(localStorage.getItem('cbt_all_submissions') || '[]'),
      exportedAt: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_ra_cbt_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const json = JSON.parse(evt.target?.result as string);
        if (json.exams && Array.isArray(json.exams)) {
          localStorage.setItem('cbt_all_exam_packages', JSON.stringify(json.exams));
          if (json.students) localStorage.setItem('cbt_master_students', JSON.stringify(json.students));
          if (json.submissions) localStorage.setItem('cbt_all_submissions', JSON.stringify(json.submissions));
          if (json.exams[0]) localStorage.setItem('cbt_active_exam', JSON.stringify(json.exams[0]));

          setStatusMessage({
            success: true,
            text: `Berhasil memulihkan ${json.exams.length} paket soal dari file backup!`,
          });
          if (onDataUpdated) onDataUpdated();
        } else {
          throw new Error('Format file backup tidak sesuai');
        }
      } catch (err: any) {
        setStatusMessage({
          success: false,
          text: `Gagal membaca file: ${err.message}`,
        });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl border border-slate-200 space-y-5 animate-slide-up text-xs">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-100 text-brand-700 rounded-2xl">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
                <span>Sinkronisasi Cloud Database (Multi-Device)</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                Simpan soal ke cloud agar otomatis tampil di semua HP & laptop siswa
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* URL Input */}
        <div className="space-y-2 bg-slate-50 p-4 rounded-2xl border border-slate-200">
          <label className="font-bold text-slate-700 block uppercase tracking-wider text-[11px]">
            Google Apps Script Web App URL
          </label>
          <input
            type="url"
            value={cloudUrl}
            onChange={(e) => setCloudUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full p-3 bg-white border border-slate-300 rounded-xl font-mono text-[11px] focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Dapatkan URL ini dari menu <b>Apps Script $\rightarrow$ Deploy as Web App</b> di Google Sheets database Anda.
          </p>
        </div>

        {/* Sync Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={handlePush}
            disabled={isPushing || !cloudUrl.trim()}
            className="py-3 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white font-bold rounded-2xl transition shadow-md flex items-center justify-center gap-2"
          >
            <CloudUpload className={`w-4 h-4 ${isPushing ? 'animate-bounce' : ''}`} />
            <span>{isPushing ? 'Mengunggah...' : 'Upload ke Cloud (Simpan)'}</span>
          </button>

          <button
            onClick={handleFetch}
            disabled={isFetching || !cloudUrl.trim()}
            className="py-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-bold rounded-2xl transition shadow-md flex items-center justify-center gap-2"
          >
            <CloudDownload className={`w-4 h-4 ${isFetching ? 'animate-bounce' : ''}`} />
            <span>{isFetching ? 'Mengambil...' : 'Tarik dari Cloud (Update)'}</span>
          </button>
        </div>

        {statusMessage && (
          <div
            className={`p-3.5 rounded-2xl border flex items-start gap-2.5 ${
              statusMessage.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {statusMessage.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            )}
            <p className="font-semibold leading-relaxed">{statusMessage.text}</p>
          </div>
        )}

        {/* Offline Backup & Restore Section */}
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
          <p className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
            Cadangan Offline (Backup / Restore File JSON)
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={handleExportBackup}
              className="flex-1 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xl flex items-center justify-center gap-1.5 transition"
            >
              <Download className="w-3.5 h-3.5 text-brand-600" />
              <span>Download Backup (.json)</span>
            </button>

            <label className="flex-1 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 font-bold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer text-center">
              <Upload className="w-3.5 h-3.5 text-emerald-600" />
              <span>Restore Backup (.json)</span>
              <input
                type="file"
                accept=".json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-2 flex justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-slate-900 text-white font-bold rounded-xl"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
