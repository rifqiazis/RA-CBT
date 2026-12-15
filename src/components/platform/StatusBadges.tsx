import type {
  EducationLevel,
  PaymentStatus,
  SchoolStatus,
  SubscriptionStatus,
} from '@/lib/supabase/database.types';

const schoolStatusStyles: Record<SchoolStatus, { label: string; className: string }> = {
  active: {
    label: 'Active',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  trial: {
    label: 'Trial',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  pending: {
    label: 'Pending',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  suspended: {
    label: 'Suspended',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  },
};

const subscriptionStatusStyles: Record<
  SubscriptionStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Active',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  trial: {
    label: 'Trial',
    className: 'border-sky-200 bg-sky-50 text-sky-700',
  },
  past_due: {
    label: 'Past due',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  suspended: {
    label: 'Suspended',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  },
  expired: {
    label: 'Expired',
    className: 'border-slate-200 bg-slate-100 text-slate-500',
  },
};

const paymentStatusStyles: Record<PaymentStatus, { label: string; className: string }> = {
  paid: {
    label: 'Paid',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  pending: {
    label: 'Pending',
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  failed: {
    label: 'Failed',
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
  expired: {
    label: 'Expired',
    className: 'border-slate-200 bg-slate-100 text-slate-500',
  },
  refunded: {
    label: 'Refunded',
    className: 'border-purple-200 bg-purple-50 text-purple-700',
  },
};

export function SchoolStatusBadge({ status }: { status: SchoolStatus }) {
  const style = schoolStatusStyles[status] ?? {
    label: status,
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export function SubscriptionStatusBadge({
  status,
  planName,
}: {
  status: SubscriptionStatus | null;
  planName?: string | null;
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
        No subscription
      </span>
    );
  }

  const style = subscriptionStatusStyles[status] ?? {
    label: status,
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${style.className}`}
      >
        {style.label}
      </span>
      {planName && (
        <span className="text-[11px] font-semibold text-slate-600">{planName}</span>
      )}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const style = paymentStatusStyles[status] ?? {
    label: status,
    className: 'border-slate-200 bg-slate-100 text-slate-600',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${style.className}`}
    >
      {style.label}
    </span>
  );
}

export function EducationLevelsList({
  levels,
}: {
  levels: EducationLevel[] | string[] | null | undefined;
}) {
  if (!levels || levels.length === 0) {
    return <span className="text-xs text-slate-400">Belum diatur</span>;
  }

  return (
    <span className="inline-flex flex-wrap gap-1">
      {levels.map((level) => (
        <span
          key={level}
          className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-extrabold tracking-wide text-slate-700"
        >
          {level}
        </span>
      ))}
    </span>
  );
}

export function formatPlatformDate(
  isoString: string | null | undefined,
  includeTime = false
): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime
      ? {
          hour: '2-digit',
          minute: '2-digit',
        }
      : {}),
  }).format(date);
}

export function formatIdrCurrency(amountIdr: number | null | undefined): string {
  if (typeof amountIdr !== 'number' || Number.isNaN(amountIdr)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amountIdr);
}
