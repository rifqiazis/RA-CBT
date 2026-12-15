import React from 'react';
import { Activity } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import { formatPlatformDate } from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import { DataTable, type DataTableColumn, EmptyState, PageHeader } from '@/components/ui';

export const dynamic = 'force-dynamic';

interface AuditViewRow {
  id: number;
  action: string;
  resourceType: string;
  resourceId: string | null;
  schoolName: string | null;
  actorUserId: string | null;
  createdAt: string;
}

export default async function PlatformAuditLogsPage() {
  const context = await requirePlatformAdminPageContext('/platform/audit');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/audit" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/audit"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/audit" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform/audit"
        />
      </PlatformShell>
    );
  }

  const { data, error } = await context.supabase
    .from('audit_logs')
    .select('id, action, resource_type, resource_id, actor_user_id, created_at, schools(name)')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    return (
      <PlatformShell
        activePath="/platform/audit"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Jejak Audit"
          message="Tidak dapat membaca tabel public.audit_logs dari Supabase."
          retryHref="/platform/audit"
        />
      </PlatformShell>
    );
  }

  const rows: AuditViewRow[] = (data ?? []).map((raw: Record<string, unknown>) => {
    const schoolJoined = Array.isArray(raw.schools) ? raw.schools[0] : raw.schools;
    return {
      id: Number(raw.id),
      action: String(raw.action),
      resourceType: String(raw.resource_type),
      resourceId: (raw.resource_id as string | null) ?? null,
      schoolName: (schoolJoined as { name?: string } | null)?.name ?? null,
      actorUserId: (raw.actor_user_id as string | null) ?? null,
      createdAt: String(raw.created_at),
    };
  });

  const columns: Array<DataTableColumn<AuditViewRow>> = [
    {
      key: 'action',
      header: 'Aksi',
      render: (r) => (
        <span className="rounded-md bg-slate-950 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
          {r.action}
        </span>
      ),
    },
    {
      key: 'resource',
      header: 'Resource',
      render: (r) => (
        <span className="font-semibold text-slate-800">
          {r.resourceType}
          {r.resourceId ? ` (${r.resourceId})` : ''}
        </span>
      ),
    },
    {
      key: 'school',
      header: 'Lingkup Tenant',
      render: (r) => (
        <span className="text-slate-600">{r.schoolName || 'Global Platform'}</span>
      ),
    },
    {
      key: 'actor',
      header: 'Actor UUID',
      render: (r) => (
        <span className="font-mono text-[11px] text-slate-500">
          {r.actorUserId ? `${r.actorUserId.slice(0, 12)}…` : 'System'}
        </span>
      ),
    },
    {
      key: 'time',
      header: 'Waktu',
      render: (r) => (
        <span className="text-xs text-slate-500">
          {formatPlatformDate(r.createdAt, true)}
        </span>
      ),
    },
  ];

  return (
    <PlatformShell
      activePath="/platform/audit"
      admin={context.admin}
      connectionStatus="connected"
    >
      <PageHeader
        eyebrow="Security & Governance"
        title="Audit Logs"
        description="Log append-only untuk tindakan administratif lintas platform, proktor, dan sekolah."
      />

      <DataTable
        caption="Riwayat audit_logs platform"
        columns={columns}
        rows={rows}
        rowKey={(r) => String(r.id)}
        emptyState={
          <EmptyState
            icon={Activity}
            title="Belum ada log audit"
            description="Tabel public.audit_logs pada database Supabase saat ini masih kosong."
          />
        }
      />
    </PlatformShell>
  );
}
