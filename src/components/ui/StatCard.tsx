import React from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';

export interface StatCardProps {
  label: string;
  value: string | number;
  description?: string;
  icon?: LucideIcon;
  tone?: 'default' | 'navy' | 'sky' | 'emerald' | 'amber' | 'rose';
  href?: string;
  badge?: React.ReactNode;
}

const ICON_TONES: Record<NonNullable<StatCardProps['tone']>, string> = {
  default: 'bg-slate-100 text-slate-700',
  navy: 'bg-white/10 text-sky-300',
  sky: 'bg-sky-50 text-sky-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  amber: 'bg-amber-50 text-amber-700',
  rose: 'bg-rose-50 text-rose-700',
};

export function StatCard({
  label,
  value,
  description,
  icon: Icon,
  tone = 'default',
  href,
  badge,
}: StatCardProps) {
  const isNavy = tone === 'navy';

  const cardBody = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs font-semibold ${
            isNavy ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          {label}
        </span>
        {Icon ? (
          <span
            aria-hidden="true"
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition ${ICON_TONES[tone]}`}
          >
            <Icon className="h-4 w-4" />
          </span>
        ) : null}
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p
          className={`text-2xl font-black tracking-tight sm:text-3xl ${
            isNavy ? 'text-white' : 'text-slate-950'
          }`}
        >
          {value}
        </p>
        {badge}
      </div>
      {description ? (
        <p
          className={`mt-1.5 text-[11px] leading-relaxed ${
            isNavy ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          {description}
        </p>
      ) : null}
    </>
  );

  const containerClass = isNavy
    ? 'block rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-sm'
    : 'block rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:border-slate-300';

  if (href) {
    return (
      <Link href={href} className={containerClass}>
        {cardBody}
      </Link>
    );
  }

  return <article className={containerClass}>{cardBody}</article>;
}
