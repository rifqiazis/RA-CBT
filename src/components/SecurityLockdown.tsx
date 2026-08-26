'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { ShieldAlert, Maximize2, AlertTriangle, CheckCircle } from 'lucide-react';
import { ViolationLog } from '../lib/types';
import { enterFullscreen, isFullscreen } from '../lib/security';

interface SecurityLockdownProps {
  enabled: boolean;
  maxViolations: number;
  onViolation: (log: ViolationLog) => void;
  onAutoSubmit: () => void;
  violationCount: number;
}

export const SecurityLockdown: React.FC<SecurityLockdownProps> = ({
  enabled,
  maxViolations,
  onViolation,
  onAutoSubmit,
  violationCount,
}) => {
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [isFullscreenMode, setIsFullscreenMode] = useState(true);

  const triggerWarning = useCallback(
    (type: ViolationLog['type'], message: string) => {
      if (!enabled) return;

      const log: ViolationLog = {
        timestamp: new Date().toISOString(),
        type,
        message,
      };

      onViolation(log);
      setWarningMessage(message);
      setWarningModalOpen(true);

      if (violationCount + 1 >= maxViolations) {
        setTimeout(() => {
          onAutoSubmit();
        }, 1500);
      }
    },
    [enabled, maxViolations, onViolation, onAutoSubmit, violationCount]
  );

  useEffect(() => {
    if (!enabled) return;

    // 1. Right Click Lockdown
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    // 2. Clipboard Lockdown
    const handleCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
    };

    // 3. DevTools & Shortcuts Lockdown
    const handleKeyDown = (e: KeyboardEvent) => {
      // F12 or Cmd+Option+I or Ctrl+Shift+I or Ctrl+U or Ctrl+P
      if (
        e.key === 'F12' ||
        (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'J')) ||
        (e.metaKey && e.altKey && (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'J')) ||
        (e.ctrlKey && (e.key === 'u' || e.key === 'U' || e.key === 'p' || e.key === 'P')) ||
        (e.metaKey && (e.key === 'p' || e.key === 'P'))
      ) {
        e.preventDefault();
        triggerWarning(
          'copy_paste',
          'Akses tombol pintas atau perkakas pengembang dinonaktifkan selama ujian.'
        );
      }
    };

    // 4. Tab Switch / Window Blur Detection
    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerWarning(
          'tab_switch',
          'Peringatan! Terdeteksi perpindahan tab atau jendela aplikasi.'
        );
      }
    };

    const handleBlur = () => {
      triggerWarning(
        'tab_switch',
        'Fokus layar keluar dari ruang ujian. Harap tetap berada di halaman ujian.'
      );
    };

    // 5. Fullscreen Exit Detection
    const handleFullscreenChange = () => {
      const active = isFullscreen();
      setIsFullscreenMode(active);
      if (!active) {
        triggerWarning(
          'fullscreen_exit',
          'Kamu telah keluar dari mode Layar Penuh (Fullscreen).'
        );
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('copy', handleCopyPaste);
    window.addEventListener('cut', handleCopyPaste);
    window.addEventListener('paste', handleCopyPaste);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('copy', handleCopyPaste);
      window.removeEventListener('cut', handleCopyPaste);
      window.removeEventListener('paste', handleCopyPaste);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, [enabled, triggerWarning]);

  if (!enabled) return null;

  const remainingStrikes = Math.max(0, maxViolations - violationCount);

  return (
    <>
      {/* Fullscreen Recovery Overlay */}
      {!isFullscreenMode && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl text-center border-4 border-amber-400 animate-slide-up">
            <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Maximize2 className="w-8 h-8 animate-bounce" />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-2">Mode Layar Penuh Diperlukan</h3>
            <p className="text-sm text-slate-600 mb-6">
              Sistem ujian mewajibkan mode layar penuh untuk menjaga fokus dan integritas.
            </p>
            <button
              onClick={async () => {
                await enterFullscreen();
                setIsFullscreenMode(true);
              }}
              className="w-full py-3.5 px-6 bg-amber-500 hover:bg-amber-600 text-white font-semibold rounded-2xl transition shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-5 h-5" />
              Kembali ke Layar Penuh
            </button>
          </div>
        </div>
      )}

      {/* Violation Warning Modal */}
      {warningModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-center border border-rose-200 animate-slide-up">
            <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-1">Peringatan Integritas Ujian</h3>
            <p className="text-xs font-semibold text-rose-500 uppercase tracking-wider mb-3">
              Pelanggaran #{violationCount} dari Maksimal {maxViolations}
            </p>
            <p className="text-sm text-slate-600 bg-rose-50 p-3.5 rounded-2xl mb-5 text-left border border-rose-100 flex items-start gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              <span>{warningMessage}</span>
            </p>

            {remainingStrikes <= 0 ? (
              <div className="p-3 bg-rose-600 text-white rounded-2xl text-sm font-medium mb-4">
                Batas toleransi habis. Ujian akan dikirimkan otomatis sekarang...
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-500">
                  Tersisa <b>{remainingStrikes} kali toleransi</b> lagi sebelum ujian ditutup otomatis.
                </p>
                <button
                  onClick={() => setWarningModalOpen(false)}
                  className="w-full py-3 px-6 bg-slate-900 hover:bg-slate-800 text-white font-medium rounded-2xl transition shadow-md flex items-center justify-center gap-2"
                >
                  <CheckCircle className="w-5 h-5 text-emerald-400" />
                  Saya Mengerti & Lanjut Mengerjakan
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
