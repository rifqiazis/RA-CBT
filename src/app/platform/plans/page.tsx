import React from 'react';
import { Settings2 } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import { formatIdrCurrency } from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import type { PlanRow } from '@/lib/supabase/database.types';
import { EmptyState, PageHeader, StatusBadge } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function PlatformPlansPage() {
  const context = await requirePlatformAdminPageContext('/platform/plans');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/plans" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/plans"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/plans" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform/plans"
        />
      </PlatformShell>
    );
  }

  const { data, error } = await context.supabase
    .from('plans')
    .select('id, code, name, price_idr, billing_period, max_students, max_teachers, is_active, created_at')
    .order('price_idr', { ascending: true });

  if (error) {
    return (
      <PlatformShell
        activePath="/platform/plans"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Katalog Paket"
          message="Tidak dapat membaca tabel public.plans dari Supabase."
          retryHref="/platform/plans"
        />
      </PlatformShell>
    );
  }

  const plans = (data ?? []) as PlanRow[];

  return (
    <PlatformShell
      activePath="/platform/plans"
      admin={context.admin}
      connectionStatus="connected"
    >
      <PageHeader
        eyebrow="Plans & Entitlements"
        title="Plans and Pricing"
        description="Katalog paket lisensi, batas kuota siswa & guru, serta siklus penagihan dari public.plans."
      />

      {plans.length === 0 ? (
        <EmptyState
          icon={Settings2}
          title="Belum ada paket harga terdaftar"
          description="Tabel public.plans pada proyek Supabase saat ini masih kosong."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map((plan) => (
            <article
              key={plan.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                  {plan.code}
                </span>
                <StatusBadge
                  label={plan.is_active ? 'Active' : 'Archived'}
                  tone={plan.is_active ? 'success' : 'neutral'}
                />
              </div>
              <h2 className="mt-3 text-lg font-black text-slate-950">{plan.name}</h2>
              <p className="mt-1 text-2xl font-black text-sky-700">
                {formatIdrCurrency(Number(plan.price_idr))}
                <span className="text-xs font-semibold text-slate-400">
                  /{plan.billing_period === 'monthly' ? 'bulan' : 'tahun'}
                </span>
              </p>
              <dl className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-xs">
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-400">
                    Maks. Siswa
                  </dt>
                  <dd className="font-extrabold text-slate-800">{plan.max_students}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase text-slate-400">
                    Maks. Guru
                  </dt>
                  <dd className="font-extrabold text-slate-800">{plan.max_teachers}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      )}
    </PlatformShell>
  );
}
