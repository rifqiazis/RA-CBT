import React from 'react';
import { CloudOff, Database, HardDrive, ShieldCheck } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import { DEFAULT_MAX_QUESTION_IMAGE_BYTES } from '@/lib/assets/validation';
import { DEFAULT_OFFLINE_LEASE_TTL_HOURS } from '@/lib/offline/leaseServer';
import { PageHeader, StatCard } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default async function PlatformSettingsPage() {
  const context = await requirePlatformAdminPageContext('/platform/settings');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/settings" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/settings"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/settings" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform/settings"
        />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell
      activePath="/platform/settings"
      admin={context.admin}
      connectionStatus="connected"
    >
      <PageHeader
        eyebrow="Platform Configuration"
        title="System Settings"
        description="Postur keamanan server, parameter penyimpanan media soal, dan kebijakan otorisasi ujian offline."
      />

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Identity & RLS Guard"
          value="getClaims()"
          description="Verifikasi JWT server-side + keanggotaan public.platform_admins"
          icon={ShieldCheck}
          tone="emerald"
        />
        <StatCard
          label="Protected Schema Tables"
          value="31 Tabel"
          description="25 tabel inti M0 + 6 tabel ekstensi gambar, proktor & offline"
          icon={Database}
          tone="sky"
        />
        <StatCard
          label="Private Media Bucket"
          value="question-assets"
          description={`Maks. ${(DEFAULT_MAX_QUESTION_IMAGE_BYTES / (1024 * 1024)).toFixed(0)} MB per gambar (JPG, PNG, WebP)`}
          icon={HardDrive}
        />
        <StatCard
          label="Offline Lease Validity"
          value={`${DEFAULT_OFFLINE_LEASE_TTL_HOURS} Jam`}
          description="Masa berlaku paket ujian offline bertanda tangan HMAC"
          icon={CloudOff}
          tone="amber"
        />
      </section>
    </PlatformShell>
  );
}
