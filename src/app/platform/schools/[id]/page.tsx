import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Building2,
  Calendar,
  CreditCard,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Phone,
  ReceiptText,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import {
  EducationLevelsList,
  formatIdrCurrency,
  formatPlatformDate,
  PaymentStatusBadge,
  SchoolStatusBadge,
  SubscriptionStatusBadge,
} from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import { fetchPlatformSchoolDetail } from '@/lib/platform/schools';

export const dynamic = 'force-dynamic';

interface PlatformSchoolDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function PlatformSchoolDetailPage({
  params,
}: PlatformSchoolDetailPageProps) {
  const { id } = await params;
  const pagePath = `/platform/schools/${id}`;
  const context = await requirePlatformAdminPageContext(pagePath);

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/schools" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref={pagePath}
        />
      </PlatformShell>
    );
  }

  if (context.status === 'error') {
    return (
      <PlatformShell activePath="/platform/schools" connectionStatus="error">
        <PlatformStateNotice
          variant="error"
          title="Verifikasi Super Admin Gagal"
          message={context.message}
          retryHref={pagePath}
        />
      </PlatformShell>
    );
  }

  const detailResult = await fetchPlatformSchoolDetail(context.supabase, id);

  if (!detailResult.ok) {
    return (
      <PlatformShell
        activePath="/platform/schools"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Detail Sekolah"
          message={detailResult.error}
          retryHref={pagePath}
        />
      </PlatformShell>
    );
  }

  if (!detailResult.data) {
    return (
      <PlatformShell
        activePath="/platform/schools"
        admin={context.admin}
        connectionStatus="connected"
      >
        <section className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Building2 className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-black text-slate-900">
            Data Sekolah Tidak Ditemukan
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500">
            Sekolah dengan ID <code className="font-mono">{id}</code> tidak terdaftar pada database
            atau telah dihapus.
          </p>
          <div className="mt-5">
            <Link
              href="/platform/schools"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Daftar Sekolah</span>
            </Link>
          </div>
        </section>
      </PlatformShell>
    );
  }

  const {
    school,
    metrics,
    activeAcademicYear,
    currentSubscription,
    subscriptionHistory,
    memberships,
    recentPayments,
    recentAuditLogs,
  } = detailResult.data;

  const numberFmt = new Intl.NumberFormat('id-ID');

  return (
    <PlatformShell
      activePath="/platform/schools"
      admin={context.admin}
      connectionStatus="connected"
    >
      <div className="mb-7 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <Link
            href="/platform/schools"
            className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke daftar sekolah</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
              School detail
            </p>
            <span className="rounded bg-slate-200/80 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
              {school.schoolCode}
            </span>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
              {school.name}
            </h1>
            <SchoolStatusBadge status={school.status} />
            <EducationLevelsList levels={school.educationLevels} />
          </div>

          <p className="mt-2 text-xs text-slate-500">
            NPSN: <strong className="font-mono text-slate-700">{school.npsn || '—'}</strong> ·
            Terdaftar {formatPlatformDate(school.createdAt)} · Pembaruan terakhir{' '}
            {formatPlatformDate(school.updatedAt, true)}
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 lg:items-end">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled
              title="Perubahan status sekolah dikunci hingga audit workflow M2 aktif"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-400"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Ubah Status (M2)</span>
            </button>
          </div>
          <span className="text-[10px] font-semibold text-slate-400">
            Mode baca terverifikasi · Mutasi status menunggu layanan audit M2
          </span>
        </div>
      </div>

      {/* Privacy-safe aggregate tenant metrics */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Registered students</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-4 text-2xl font-black text-slate-950">
            {numberFmt.format(metrics.totalStudents)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {numberFmt.format(metrics.activeStudents)} siswa aktif (agregat tanpa mengekspos data
            pribadi)
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">School staff</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-4 text-2xl font-black text-slate-950">
            {numberFmt.format(metrics.totalMemberships)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {metrics.schoolAdmins} admin · {metrics.teachers} guru · {metrics.proctors} pengawas
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Classes &amp; exams</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <BookOpen className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-4 text-2xl font-black text-slate-900">
            {numberFmt.format(metrics.classesCount)} Kelas
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {numberFmt.format(metrics.examsCount)} paket ujian terdaftar
          </p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Subscription status</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <CreditCard className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-4">
            <SubscriptionStatusBadge
              status={currentSubscription?.status ?? null}
              planName={currentSubscription?.planName ?? null}
            />
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            {currentSubscription?.endsAt
              ? `Berlaku s.d. ${formatPlatformDate(currentSubscription.endsAt)}`
              : currentSubscription?.trialEndsAt
                ? `Trial s.d. ${formatPlatformDate(currentSubscription.trialEndsAt)}`
                : 'Belum ada periode berakhir'}
          </p>
        </article>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        {/* School Profile Card */}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Profil &amp; Identitas Sekolah</h2>
          <p className="mt-1 text-xs text-slate-500">
            Metadata tenant dari tabel <code>public.schools</code>.
          </p>

          <dl className="mt-5 grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Kode Sekolah / NPSN
              </dt>
              <dd className="mt-1 font-mono font-bold text-slate-900">
                {school.schoolCode} · {school.npsn || 'NPSN belum diisi'}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Jenjang Pendidikan
              </dt>
              <dd className="mt-1.5">
                <EducationLevelsList levels={school.educationLevels} />
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Mail className="h-3 w-3" /> Email &amp; Kontak
              </dt>
              <dd className="mt-1 font-semibold text-slate-800">
                {school.email || '—'}
                {school.phone ? (
                  <span className="mt-0.5 flex items-center gap-1 text-[11px] font-normal text-slate-500">
                    <Phone className="h-3 w-3" /> {school.phone}
                  </span>
                ) : null}
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5">
              <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Calendar className="h-3 w-3" /> Tahun Ajaran &amp; Zona Waktu
              </dt>
              <dd className="mt-1 font-semibold text-slate-800">
                {activeAcademicYear ? activeAcademicYear.name : 'Belum diatur'}
                <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                  {school.timezone}
                </span>
              </dd>
            </div>

            <div className="rounded-xl bg-slate-50 p-3.5 sm:col-span-2">
              <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <MapPin className="h-3 w-3" /> Alamat
              </dt>
              <dd className="mt-1 font-medium text-slate-700">
                {[school.address, school.city, school.province].filter(Boolean).join(', ') ||
                  'Alamat belum dilengkapi'}
              </dd>
            </div>
          </dl>
        </article>

        {/* Subscription & Entitlements Card */}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">
            Langganan &amp; Kuota Lisensi
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Status kontrak dari <code>public.school_subscriptions</code> dan{' '}
            <code>public.plans</code>.
          </p>

          {!currentSubscription ? (
            <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
              <CreditCard className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-3 text-xs font-bold text-slate-700">
                Belum ada paket langganan
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Sekolah ini belum memiliki baris aktif pada tabel{' '}
                <code>public.school_subscriptions</code>.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      {currentSubscription.planName || 'Custom Plan'}{' '}
                      {currentSubscription.planCode ? (
                        <span className="font-mono text-[11px] text-slate-500">
                          ({currentSubscription.planCode})
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {formatIdrCurrency(currentSubscription.priceIdr)} ·{' '}
                      {currentSubscription.billingPeriod === 'monthly' ? 'Bulanan' : 'Tahunan'}
                    </p>
                  </div>
                  <SubscriptionStatusBadge status={currentSubscription.status} />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200/80 pt-3 text-xs">
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Kuota Siswa</p>
                    <p className="mt-0.5 font-extrabold text-slate-800">
                      {numberFmt.format(metrics.totalStudents)} /{' '}
                      {currentSubscription.maxStudents != null
                        ? numberFmt.format(currentSubscription.maxStudents)
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Kuota Guru</p>
                    <p className="mt-0.5 font-extrabold text-slate-800">
                      {numberFmt.format(metrics.teachers)} /{' '}
                      {currentSubscription.maxTeachers != null
                        ? numberFmt.format(currentSubscription.maxTeachers)
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Mulai</p>
                    <p className="mt-0.5 font-semibold text-slate-700">
                      {formatPlatformDate(currentSubscription.startsAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400">Berakhir</p>
                    <p className="mt-0.5 font-semibold text-slate-700">
                      {formatPlatformDate(
                        currentSubscription.endsAt ?? currentSubscription.trialEndsAt
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {subscriptionHistory.length > 1 && (
                <div>
                  <p className="mb-2 text-[11px] font-bold text-slate-500">
                    Riwayat Langganan ({subscriptionHistory.length})
                  </p>
                  <div className="space-y-1.5">
                    {subscriptionHistory.slice(0, 3).map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-[11px]"
                      >
                        <span className="font-semibold text-slate-700">
                          {sub.planName || sub.planCode || 'Plan'} ·{' '}
                          {formatPlatformDate(sub.startsAt)}
                        </span>
                        <SubscriptionStatusBadge status={sub.status} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </article>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-3">
        {/* Staff Memberships */}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Keanggotaan Staf</h2>
              <p className="mt-1 text-xs text-slate-500">Admin sekolah, guru, dan pengawas.</p>
            </div>
            <Users className="h-4 w-4 text-slate-400" />
          </div>

          {memberships.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Belum ada keanggotaan staf pada sekolah ini.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {memberships.slice(0, 6).map((member) => (
                <div
                  key={member.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold text-slate-800">
                      {member.fullName || `User ${member.userId.slice(0, 8)}…`}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Status: {member.status} · {formatPlatformDate(member.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {member.role.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Recent Payments */}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Pembayaran Terbaru</h2>
              <p className="mt-1 text-xs text-slate-500">Catatan transaksi tenant ini.</p>
            </div>
            <ReceiptText className="h-4 w-4 text-slate-400" />
          </div>

          {recentPayments.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Belum ada catatan pembayaran untuk sekolah ini.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {recentPayments.map((payment) => (
                <div
                  key={payment.id}
                  className="flex items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800">
                      {formatIdrCurrency(payment.amountIdr)}
                    </p>
                    <p className="truncate text-[10px] text-slate-400">
                      {payment.provider}
                      {payment.providerReference ? ` · ${payment.providerReference}` : ''} ·{' '}
                      {formatPlatformDate(payment.createdAt)}
                    </p>
                  </div>
                  <PaymentStatusBadge status={payment.status} />
                </div>
              ))}
            </div>
          )}
        </article>

        {/* School Audit Trail */}
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Aktivitas Audit Tenant</h2>
              <p className="mt-1 text-xs text-slate-500">Log tindakan terkait sekolah ini.</p>
            </div>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>

          {recentAuditLogs.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
              Belum ada log audit pada sekolah ini.
            </p>
          ) : (
            <div className="mt-4 space-y-2">
              {recentAuditLogs.slice(0, 6).map((audit) => (
                <div
                  key={audit.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                      {audit.action}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {formatPlatformDate(audit.createdAt, true)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    {audit.resourceType}
                    {audit.resourceId ? ` (${audit.resourceId})` : ''} · Oleh{' '}
                    <span className="font-semibold">
                      {audit.actorName ||
                        (audit.actorUserId ? `${audit.actorUserId.slice(0, 8)}…` : 'System')}
                    </span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </PlatformShell>
  );
}
