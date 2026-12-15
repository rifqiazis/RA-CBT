import React from 'react';
import { ReceiptText } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import {
  formatIdrCurrency,
  formatPlatformDate,
  PaymentStatusBadge,
} from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import type { PaymentStatus } from '@/lib/supabase/database.types';
import { DataTable, type DataTableColumn, EmptyState, PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';

interface PaymentViewRow {
  id: string;
  schoolName: string;
  schoolCode: string;
  provider: string;
  providerReference: string | null;
  amountIdr: number;
  status: PaymentStatus;
  createdAt: string;
}

export default async function PlatformPaymentsPage() {
  const context = await requirePlatformAdminPageContext('/platform/payments');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/payments" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/payments"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/payments" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform/payments"
        />
      </PlatformShell>
    );
  }

  const { data, error } = await context.supabase
    .from('payments')
    .select(
      'id, provider, provider_reference, amount_idr, status, created_at, schools(name, school_code)'
    )
    .order('created_at', { ascending: false })
    .limit(50);

  if (error) {
    return (
      <PlatformShell
        activePath="/platform/payments"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Transaksi Pembayaran"
          message="Tidak dapat membaca tabel public.payments dari Supabase."
          retryHref="/platform/payments"
        />
      </PlatformShell>
    );
  }

  const rows: PaymentViewRow[] = (data ?? []).map((raw: Record<string, unknown>) => {
    const schoolJoined = Array.isArray(raw.schools) ? raw.schools[0] : raw.schools;
    return {
      id: String(raw.id),
      schoolName: (schoolJoined as { name?: string } | null)?.name ?? '—',
      schoolCode: (schoolJoined as { school_code?: string } | null)?.school_code ?? '—',
      provider: String(raw.provider ?? 'manual'),
      providerReference: (raw.provider_reference as string | null) ?? null,
      amountIdr: Number(raw.amount_idr ?? 0),
      status: raw.status as PaymentStatus,
      createdAt: String(raw.created_at),
    };
  });

  const columns: Array<DataTableColumn<PaymentViewRow>> = [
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
      key: 'provider',
      header: 'Penyedia & Referensi',
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-800">{r.provider}</p>
          <p className="font-mono text-[11px] text-slate-400">
            {r.providerReference || '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      render: (r) => (
        <span className="font-extrabold text-slate-900">
          {formatIdrCurrency(r.amountIdr)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <PaymentStatusBadge status={r.status} />,
    },
    {
      key: 'date',
      header: 'Tanggal',
      render: (r) => (
        <span className="text-xs text-slate-500">
          {formatPlatformDate(r.createdAt, true)}
        </span>
      ),
    },
  ];

  return (
    <PlatformShell
      activePath="/platform/payments"
      admin={context.admin}
      connectionStatus="connected"
    >
      <PageHeader
        eyebrow="Billing Ledger"
        title="Payment Management"
        description="Catatan tagihan dan pembayaran langganan sekolah dari tabel public.payments."
      />

      <DataTable
        caption="Daftar transaksi pembayaran"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.id}
        emptyState={
          <EmptyState
            icon={ReceiptText}
            title="Belum ada transaksi pembayaran"
            description="Tabel public.payments pada database Supabase saat ini masih kosong."
          />
        }
      />
    </PlatformShell>
  );
}
