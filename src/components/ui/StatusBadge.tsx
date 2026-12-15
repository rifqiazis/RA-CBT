import React from 'react';

export type BadgeTone =
  | 'neutral'
  | 'primary'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'purple';

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'border-slate-200 bg-slate-100 text-slate-700',
  primary: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  info: 'border-sky-200 bg-sky-50 text-sky-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  danger: 'border-rose-200 bg-rose-50 text-rose-700',
  purple: 'border-purple-200 bg-purple-50 text-purple-700',
};

const STATUS_PRESETS: Record<string, { label: string; tone: BadgeTone }> = {
  // School / Subscription / Payment
  active: { label: 'Active', tone: 'success' },
  aktif: { label: 'Aktif', tone: 'success' },
  trial: { label: 'Trial', tone: 'info' },
  pending: { label: 'Pending', tone: 'warning' },
  past_due: { label: 'Past Due', tone: 'warning' },
  suspended: { label: 'Suspended', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  expired: { label: 'Expired', tone: 'neutral' },
  paid: { label: 'Paid', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'purple' },
  draft: { label: 'Draft', tone: 'neutral' },
  selesai: { label: 'Selesai', tone: 'primary' },

  // Proctor session & participant monitoring statuses
  scheduled: { label: 'Scheduled', tone: 'info' },
  open: { label: 'Open', tone: 'success' },
  paused: { label: 'Paused', tone: 'warning' },
  closed: { label: 'Closed', tone: 'neutral' },
  not_started: { label: 'Not Started', tone: 'neutral' },
  ready: { label: 'Offline Ready', tone: 'info' },
  in_progress: { label: 'In Progress', tone: 'primary' },
  submitted: { label: 'Submitted', tone: 'success' },
  offline: { label: 'Offline', tone: 'warning' },
  pending_sync: { label: 'Pending Sync', tone: 'warning' },
  syncing: { label: 'Syncing...', tone: 'info' },
  synced: { label: 'Synced', tone: 'success' },
  sync_error: { label: 'Sync Failed', tone: 'danger' },
  suspicious_activity: { label: 'Suspicious Activity', tone: 'danger' },

  // Attendance
  present: { label: 'Hadir', tone: 'success' },
  absent: { label: 'Tidak Hadir', tone: 'danger' },
  excused: { label: 'Izin', tone: 'warning' },
  disqualified: { label: 'Diskualifikasi', tone: 'danger' },
  unknown: { label: 'Belum Dicatat', tone: 'neutral' },
};

export interface StatusBadgeProps {
  status?: string;
  label?: string;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  tone,
  dot = false,
  className = '',
}: StatusBadgeProps) {
  const key = status?.toLowerCase().trim() ?? '';
  const preset = STATUS_PRESETS[key];
  const resolvedTone: BadgeTone = tone ?? preset?.tone ?? 'neutral';
  const resolvedLabel = label ?? preset?.label ?? status ?? '—';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${TONE_CLASSES[resolvedTone]} ${className}`}
    >
      {dot && (
        <span
          aria-hidden="true"
          className="h-1.5 w-1.5 rounded-full bg-current opacity-80"
        />
      )}
      <span>{resolvedLabel}</span>
    </span>
  );
}
