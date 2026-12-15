import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock3,
  CreditCard,
  FlaskConical,
  GraduationCap,
  ReceiptText,
  ShieldCheck,
} from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import {
  EducationLevelsList,
  formatPlatformDate,
  SchoolStatusBadge,
} from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import { fetchPlatformDashboardOverview } from '@/lib/platform/dashboard';

export const dynamic = 'force-dynamic';

export default async function PlatformOverviewPage() {
  const context = await requirePlatformAdminPageContext('/platform');

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform"
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref="/platform"
        />
      </PlatformShell>
    );
  }

  const overviewResult = await fetchPlatformDashboardOverview(context.supabase);

  if (!overviewResult.ok) {
    return (
      <PlatformShell
        activePath="/platform"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Metrik Live Platform"
          message={overviewResult.error}
          retryHref="/platform"
        />
      </PlatformShell>
    );
  }

  const { counts, recentSchools, recentAuditActivities } = overviewResult.data;
  const numberFmt = new Intl.NumberFormat('id-ID');

  const primaryMetrics = [
    {
      label: 'Total registered schools',
      value: numberFmt.format(counts.totalSchools),
      note: 'Seluruh tenant terdaftar di public.schools',
      icon: Building2,
      href: '/platform/schools',
    },
    {
      label: 'Active schools',
      value: numberFmt.format(counts.activeSchools),
      note: 'Sekolah berstatus operasional aktif',
      icon: CheckCircle2,
      href: '/platform/schools?status=active',
    },
    {
      label: 'Trial schools',
      value: numberFmt.format(counts.trialSchools),
      note: 'Sekolah dalam masa uji coba (trial)',
      icon: FlaskConical,
      href: '/platform/schools?status=trial',
    },
    {
      label: 'Suspended schools',
      value: numberFmt.format(counts.suspendedSchools),
      note: 'Sekolah ditangguhkan sementara',
      icon: Ban,
      href: '/platform/schools?status=suspended',
    },
    {
      label: 'Active subscriptions',
      value: numberFmt.format(counts.activeSubscriptions),
      note: 'Kontrak aktif di public.school_subscriptions',
      icon: CreditCard,
      href: '/platform/schools',
    },
    {
      label: 'Registered students',
      value: numberFmt.format(counts.registeredStudents),
      note: 'Agregat jumlah siswa lintas tenant (tanpa mengekspos PII)',
      icon: GraduationCap,
      href: '/platform/schools',
    },
    {
      label: 'Pending payments',
      value: numberFmt.format(counts.pendingPayments),
      note: 'Tagihan menunggu konfirmasi pembayaran',
      icon: ReceiptText,
      href: '/platform/schools',
    },
  ];

  return (
    <PlatformShell
      activePath="/platform"
      admin={context.admin}
      connectionStatus="connected"
    >
      <div className="mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
            Platform overview
          </p>
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
            Selamat datang di RA-CBT Console
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">
            Pusat kendali berbasis Supabase PostgreSQL untuk memantau tenant sekolah, status
            langganan, pembayaran, dan jejak audit secara real-time.
          </p>
        </div>
        <Link
          href="/platform/schools"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
        >
          <Building2 className="h-4 w-4" />
          <span>Kelola sekolah</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <section
        aria-label="Platform metrics"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {primaryMetrics.map(({ label, value, note, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition group-hover:bg-slate-950 group-hover:text-white">
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-5 text-3xl font-black tracking-tight text-slate-950">
              {value}
            </p>
            <p className="mt-2 text-[11px] text-slate-400">{note}</p>
          </Link>
        ))}

        <article className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Security posture</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-sky-300">
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-5 text-lg font-black tracking-tight text-white">
            Server Guard + RLS
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
            Diverifikasi melalui <code>getClaims()</code> dan keanggotaan{' '}
            <code>public.platform_admins</code> tanpa kunci <code>service_role</code> di browser.
          </p>
        </article>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Recent schools</h2>
              <p className="mt-1 text-xs text-slate-500">
                Sekolah terbaru yang terdaftar di database platform.
              </p>
            </div>
            <Link
              href="/platform/schools"
              className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900"
            >
              <span>Lihat semua</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentSchools.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
              <Building2 className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-3 text-xs font-bold text-slate-700">
                Belum ada sekolah terdaftar
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Tabel <code>public.schools</code> pada proyek Supabase ini masih kosong.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
              {recentSchools.map((school) => (
                <Link
                  key={school.id}
                  href={`/platform/schools/${school.id}`}
                  className="flex flex-col gap-2.5 bg-white px-4 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-xs font-extrabold text-slate-900">
                        {school.name}
                      </p>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {school.schoolCode}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      NPSN: {school.npsn || '—'}
                      {school.city ? ` · ${school.city}` : ''}
                      {' · '}
                      Terdaftar {formatPlatformDate(school.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <EducationLevelsList levels={school.educationLevels} />
                    <SchoolStatusBadge status={school.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Recent audit activities
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Aktivitas terbaru dari tabel <code>public.audit_logs</code>.
              </p>
            </div>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          {recentAuditActivities.length === 0 ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
              <Clock3 className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-3 text-xs font-bold text-slate-700">
                Belum ada aktivitas audit
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Event sensitif lintas platform dan tenant akan otomatis tampil di sini saat tercatat
                pada <code>public.audit_logs</code>.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {recentAuditActivities.map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                        {item.action}
                      </span>
                      <span className="text-[11px] font-bold text-slate-700">
                        {item.resourceType}
                        {item.resourceId ? ` (${item.resourceId})` : ''}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Oleh:{' '}
                      <span className="font-semibold text-slate-700">
                        {item.actorName ||
                          (item.actorUserId ? `${item.actorUserId.slice(0, 8)}…` : 'System')}
                      </span>
                      {item.schoolName ? (
                        <>
                          {' · '}
                          Sekolah:{' '}
                          <span className="font-semibold text-slate-700">
                            {item.schoolName}
                            {item.schoolCode ? ` (${item.schoolCode})` : ''}
                          </span>
                        </>
                      ) : (
                        ' · Lingkup Platform'
                      )}
                    </p>
                  </div>
                  <span className="shrink-0 text-right text-[10px] font-semibold text-slate-400">
                    {formatPlatformDate(item.createdAt, true)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </PlatformShell>
  );
}
