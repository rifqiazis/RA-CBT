'use client';

import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastNotificationProps {
  message: string | null;
  tone?: 'success' | 'error' | 'info';
  onDismiss?: () => void;
}

export function ToastNotification({
  message,
  tone = 'success',
  onDismiss,
}: ToastNotificationProps) {
  if (!message) return null;

  const styles =
    tone === 'error'
      ? 'border-rose-200 bg-rose-950 text-white'
      : tone === 'info'
        ? 'border-slate-700 bg-slate-900 text-white'
        : 'border-emerald-500/30 bg-slate-950 text-white';

  const Icon =
    tone === 'error' ? AlertCircle : tone === 'info' ? Info : CheckCircle2;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold shadow-lg ${styles}`}
    >
      <div className="flex items-center gap-2.5">
        <Icon
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 ${
            tone === 'error'
              ? 'text-rose-400'
              : tone === 'info'
                ? 'text-sky-400'
                : 'text-emerald-400'
          }`}
        />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi"
          className="rounded-lg p-1 text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}
