'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Maximize2, ShieldAlert } from 'lucide-react';
import type { ViolationLog } from '@/lib/types';
import {
  enterFullscreen,
  isFullscreen,
  isFullscreenSupported,
} from '@/lib/security';
import { Modal } from '@/components/ui/Modal';

interface SecurityLockdownProps {
  enabled: boolean;
  maxViolations: number;
  onViolation: (log: ViolationLog) => void;
  onAutoSubmit: () => void;
  violationCount: number;
}

/**
 * Examination integrity monitor:
 * - Monitors tab/window visibility changes, clipboard/contextmenu restrictions, and fullscreen exits.
 * - Gracefully skips mandatory fullscreen overlay on smartphones (e.g., iOS Safari) where
 *   the Fullscreen API is not supported by the browser engine, preventing mobile lockouts.
 */
export const SecurityLockdown: React.FC<SecurityLockdownProps> = ({
  enabled,
  maxViolations,
  onViolation,
  onAutoSubmit,
  violationCount,
}) => {
  const [warningModalOpen, setWarningModalOpen] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [fullscreenPromptOpen, setFullscreenPromptOpen] = useState(false);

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
        }, 1400);
      }
    },
    [enabled, maxViolations, onViolation, onAutoSubmit, violationCount]
  );

  useEffect(() => {
    if (!enabled) return;

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        (e.ctrlKey &&
          e.shiftKey &&
          (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'J')) ||
        (e.metaKey &&
          e.altKey &&
          (e.key === 'I' || e.key === 'i' || e.key === 'C' || e.key === 'J')) ||
        (e.ctrlKey && (e.key === 'u' || e.key === 'U' || e.key === 'p' || e.key === 'P')) ||
        (e.metaKey && (e.key === 'p' || e.key === 'P'))
      ) {
        e.preventDefault();
        triggerWarning(
          'copy_paste',
          'Tombol pintas cetak atau perkakas pengembang dinonaktifkan selama sesi ujian.'
        );
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerWarning(
          'tab_switch',
          'Terdeteksi perpindahan tab atau aplikasi di luar ruang ujian.'
        );
      }
    };

    const handleFullscreenChange = () => {
      if (!isFullscreenSupported()) return;
      const active = isFullscreen();
      if (!active) {
        setFullscreenPromptOpen(true);
        triggerWarning(
          'fullscreen_exit',
          'Anda keluar dari mode Layar Penuh (Fullscreen) selama ujian.'
        );
      } else {
        setFullscreenPromptOpen(false);
      }
    };

    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('copy', handleCopyPaste);
    window.addEventListener('cut', handleCopyPaste);
    window.addEventListener('paste', handleCopyPaste);
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);

    return () => {
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('copy', handleCopyPaste);
      window.removeEventListener('cut', handleCopyPaste);
      window.removeEventListener('paste', handleCopyPaste);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, [enabled, triggerWarning]);

  if (!enabled) return null;

  const remainingStrikes = Math.max(0, maxViolations - violationCount);

  return (
    <>
      <Modal
        open={fullscreenPromptOpen && isFullscreenSupported()}
        onClose={() => setFullscreenPromptOpen(false)}
        title="Mode Layar Penuh Diperlukan"
        description="Gunakan mode layar penuh untuk menjaga fokus selama mengerjakan ujian."
        maxWidthClass="max-w-md"
        lightDismiss={false}
      >
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Maximize2 className="h-6 w-6" />
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            Klik tombol di bawah untuk kembali ke mode layar penuh dan melanjutkan pengerjaan.
          </p>
          <button
            type="button"
            onClick={async () => {
              await enterFullscreen();
              setFullscreenPromptOpen(false);
            }}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white transition hover:bg-slate-800"
          >
            <Maximize2 className="h-4 w-4" />
            <span>Kembali ke Layar Penuh</span>
          </button>
        </div>
      </Modal>

      <Modal
        open={warningModalOpen}
        onClose={() => setWarningModalOpen(false)}
        title="Catatan Integritas Sesi Ujian"
        description={`Peringatan ke-${violationCount} dari batas toleransi ${maxViolations} kali`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{warningMessage}</span>
          </div>

          {remainingStrikes <= 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-rose-600 p-3 text-xs font-bold text-white">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>Batas toleransi tercapai. Jawaban dikirimkan otomatis...</span>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-500">
                Tersisa <strong>{remainingStrikes} toleransi</strong> sebelum ujian dikumpulkan
                secara otomatis. Catatan ini disimpan untuk ditinjau Pengawas Ujian.
              </p>
              <button
                type="button"
                onClick={() => setWarningModalOpen(false)}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white transition hover:bg-slate-800"
              >
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span>Saya Mengerti, Lanjutkan Ujian</span>
              </button>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
};
