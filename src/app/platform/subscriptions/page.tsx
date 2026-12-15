import React from 'react';
import { CreditCard, Lock } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import {
  formatIdrCurrency,
  formatPlatformDate,
  SubscriptionStatusBadge,
} from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import type { BillingPeriod, SubscriptionStatus } from '@/lib/supabase/database.types';
import { DataTable, type DataTableColumn, EmptyState, PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';

interface SubscriptionRowView {
  id: string;
  schoolName: string;
  schoolCode: string;
  planName: string;
  billingPeriod: BillingPeriod | null;
  priceIdr: number | null;
  status: SubscriptionStatus;
  startsAt: string;
  endsAt: string | null;
}

export default async function PlatformSubscriptionsPage() {
  const context = await requirePlatformAdminPageContext('/platform/subscriptions');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/subscriptions" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/subscriptions"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/subscriptions" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform/subscriptions"
        />
      </PlatformShell>
    );
  }

  const { data, error } = await context.supabase
    .from('school_subscriptions')
    .select(
      'id, status, starts_at, ends_at, trial_ends_at, schools(name, school_code), plans(name, billing_period, price_idr)'
    )
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return (
      <PlatformShell
        activePath="/platform/subscriptions"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Data Langganan"
          message="Tidak dapat membaca tabel public.school_subscriptions dari Supabase."
          retryHref="/platform/subscriptions"
        />
      </PlatformShell>
    );
  }

  const rows: SubscriptionRowView[] = (data ?? []).map((raw: Record<string, unknown>) => {
    const schoolJoined = Array.isArray(raw.schools) ? raw.schools[0] : raw.schools;
    const planJoined = Array.isArray(raw.plans) ? raw.plans[0] : raw.plans;
    return {
      id: String(raw.id),
      schoolName: (schoolJoined as { name?: string } | null)?.name ?? '—',
      schoolCode: (schoolJoined as { school_code?: string } | null)?.school_code ?? '—',
      planName: (planJoined as { name?: string } | null)?.name ?? 'Custom Plan',
      billingPeriod:
        ((planJoined as { billing_period?: BillingPeriod } | null)?.billing_period ??
          null),
      priceIdr:
        typeof (planJoined as { price_idr?: number } | null)?.price_idr === 'number'
          ? (planJoined as { price_idr: number }).price_idr
          : null,
      status: raw.status as SubscriptionStatus,
      startsAt: String(raw.starts_at),
      endsAt: (raw.ends_at as string | null) ?? (raw.trial_ends_at as string | null) ?? null,
    };
  });

  const columns: Array<DataTableColumn<SubscriptionRowView>> = [
    {
      key: 'school',
      header: 'Sekolah',
      render: (r) => (
        <div>
          <p className="font-extrabold text-slate-900">{r.schoolName}</p>
          <p className="font-mono text-[11px] text-slate-500">{r.schoolCode}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Paket & Siklus',
      render: (r) => (
        <div>
          <p className="font-bold text-slate-800">{r.planName}</p>
          <p className="text-[11px] text-slate-500">
            {formatIdrCurrency(r.priceIdr)} ·{' '}
            {r.billingPeriod === 'monthly' ? 'Bulanan' : 'Tahunan'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <SubscriptionStatusBadge status={r.status} />,
    },
    {
      key: 'period',
      header: 'Periode Aktif',
      render: (r) => (
        <span className="text-xs text-slate-600">
          {formatPlatformDate(r.startsAt)} — {formatPlatformDate(r.endsAt)}
        </span>
      ),
    },
  ];

  return (
    <PlatformShell
      activePath="/platform/subscriptions"
      admin={context.admin}
      connectionStatus="connected"
    >
      <PageHeader
        eyebrow="Commerce & Entitlements"
        title="Subscription Management"
        description="Pantau status kontrak langganan sekolah dari tabel public.school_subscriptions."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-500">
            <Lock className="h-3.5 w-3.5" />
            <span>Override Manual Menunggu Audit M2</span>
          </span>
        }
      />

      <DataTable
        caption="Daftar langganan sekolah"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        emptyState={
          <EmptyState
            icon={CreditCard}
            title="Belum ada kontrak langganan"
            description="Tabel public.school_subscriptions pada database Supabase saat ini masih kosong."
          />
        }
      />
    </PlatformShell>
  );
}
