import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  FileUp,
  Lock,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';
import { PlatformStateNotice } from '@/components/platform/PlatformStateNotice';
import {
  EducationLevelsList,
  formatPlatformDate,
  SchoolStatusBadge,
  SubscriptionStatusBadge,
} from '@/components/platform/StatusBadges';
import { requirePlatformAdminPageContext } from '@/lib/platform/auth';
import {
  fetchPlatformSchoolsList,
  type SchoolStatusFilter,
} from '@/lib/platform/schools';

export const dynamic = 'force-dynamic';

interface PlatformSchoolsPageProps {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
  }>;
}

const statusOptions: Array<{ value: SchoolStatusFilter; label: string }> = [
  { value: 'all', label: 'Semua status' },
  { value: 'active', label: 'Active' },
  { value: 'trial', label: 'Trial' },
  { value: 'pending', label: 'Pending' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'cancelled', label: 'Cancelled' },
];

function buildSchoolsQueryHref(params: {
  q?: string;
  status?: SchoolStatusFilter;
  page?: number;
}): string {
  const search = new URLSearchParams();
  if (params.q && params.q.trim().length > 0) {
    search.set('q', params.q.trim());
  }
  if (params.status && params.status !== 'all') {
    search.set('status', params.status);
  }
  if (params.page && params.page > 1) {
    search.set('page', String(params.page));
  }
  const qs = search.toString();
  return qs ? `/platform/schools?${qs}` : '/platform/schools';
}

export default async function PlatformSchoolsPage({
  searchParams,
}: PlatformSchoolsPageProps) {
  const resolvedParams = await searchParams;
  const currentHref = buildSchoolsQueryHref({
    q: resolvedParams?.q,
    status: resolvedParams?.status as SchoolStatusFilter | undefined,
    page: resolvedParams?.page ? Number(resolvedParams.page) : 1,
  });

  const context = await requirePlatformAdminPageContext(currentHref);

  if (context.status === 'unconfigured') {
    return (
      <PlatformShell activePath="/platform/schools" connectionStatus="unconfigured">
        <PlatformStateNotice
          variant="unconfigured"
          title="Koneksi Supabase Belum Dikonfigurasi"
          message={context.reason}
          retryHref="/platform/schools"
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
          retryHref="/platform/schools"
        />
      </PlatformShell>
    );
  }

  const listResult = await fetchPlatformSchoolsList(context.supabase, {
    query: resolvedParams?.q,
    status: resolvedParams?.status,
    page: resolvedParams?.page,
  });

  if (!listResult.ok) {
    return (
      <PlatformShell
        activePath="/platform/schools"
        admin={context.admin}
        connectionStatus="error"
      >
        <PlatformStateNotice
          variant="error"
          title="Gagal Memuat Daftar Sekolah"
          message={listResult.error}
          retryHref={currentHref}
        />
      </PlatformShell>
    );
  }

  const { schools, pagination, filters } = listResult.data;
  const hasActiveFilters = filters.query.length > 0 || filters.status !== 'all';

  return (
    <PlatformShell
      activePath="/platform/schools"
      admin={context.admin}
      connectionStatus="connected"
    >
      <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <Link
            href="/platform"
            className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Kembali ke overview</span>
          </Link>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
            Tenant management
          </p>
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">
            Schools
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Kelola direktori sekolah pelanggan, jenjang pendidikan, dan status langganannya.
          </p>
        </div>

        <div className="flex flex-col items-start gap-1.5 md:items-end">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled
              title="Dikunci hingga validasi server & audit logging M2 selesai"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-400"
            >
              <FileUp className="h-4 w-4" />
              <span>Import</span>
            </button>
            <button
              type="button"
              disabled
              title="Dikunci hingga validasi server & audit logging M2 selesai"
              className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-slate-300 px-4 py-3 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah sekolah</span>
            </button>
          </div>
          <p className="flex items-center gap-1 text-[10px] font-semibold text-slate-400">
            <Lock className="h-3 w-3" />
            <span>Pembuatan sekolah dikunci hingga validasi server &amp; audit logging aktif (M2)</span>
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <form
          method="get"
          action="/platform/schools"
          className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex w-full max-w-xl items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 focus-within:border-slate-900 focus-within:bg-white">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input
              type="search"
              name="q"
              defaultValue={filters.query}
              aria-label="Cari sekolah"
              placeholder="Cari nama sekolah, NPSN, atau kode sekolah..."
              className="w-full bg-transparent text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
              <label htmlFor="school-status-filter" className="sr-only">
                Filter status sekolah
              </label>
              <select
                id="school-status-filter"
                name="status"
                defaultValue={filters.status}
                className="bg-transparent text-xs font-bold text-slate-700 outline-none"
              >
                {statusOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800"
            >
              <span>Terapkan</span>
            </button>

            {hasActiveFilters && (
              <Link
                href="/platform/schools"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-950"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </Link>
            )}
          </div>
        </form>

        <div className="mt-5 overflow-hidden rounded-xl border border-slate-100">
          <div className="hidden grid-cols-[2.2fr_1fr_1fr_1fr_1.4fr_1fr_auto] items-center gap-3 bg-slate-50 px-4 py-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 lg:grid">
            <span>Nama sekolah &amp; kode</span>
            <span>NPSN</span>
            <span>Jenjang</span>
            <span>Status sekolah</span>
            <span>Status langganan</span>
            <span>Terdaftar</span>
            <span className="text-right">Detail</span>
          </div>

          {schools.length === 0 ? (
            <div className="px-4 py-16 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                <Building2 className="h-6 w-6" />
              </div>
              {hasActiveFilters ? (
                <>
                  <p className="mt-4 text-sm font-extrabold text-slate-800">
                    Tidak ada sekolah yang cocok
                  </p>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                    Pencarian{' '}
                    {filters.query ? (
                      <>
                        untuk <strong>&ldquo;{filters.query}&rdquo;</strong>{' '}
                      </>
                    ) : null}
                    {filters.status !== 'all' ? (
                      <>
                        dengan filter status <strong>{filters.status}</strong>{' '}
                      </>
                    ) : null}
                    tidak menemukan hasil di database.
                  </p>
                  <div className="mt-4">
                    <Link
                      href="/platform/schools"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Tampilkan semua sekolah</span>
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-4 text-sm font-extrabold text-slate-800">
                    Belum ada sekolah terdaftar
                  </p>
                  <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500">
                    Tabel <code>public.schools</code> saat ini masih kosong. Tombol tambah sekolah
                    dikunci hingga validasi server dan pencatatan audit (M2) diaktifkan.
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {schools.map((school) => (
                <div
                  key={school.id}
                  className="grid grid-cols-1 gap-3 bg-white px-4 py-4 transition hover:bg-slate-50/80 lg:grid-cols-[2.2fr_1fr_1fr_1fr_1.4fr_1fr_auto] lg:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/platform/schools/${school.id}`}
                        className="truncate text-xs font-extrabold text-slate-900 hover:text-sky-700"
                      >
                        {school.name}
                      </Link>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {school.schoolCode}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {[school.city, school.province].filter(Boolean).join(', ') ||
                        'Lokasi belum dilengkapi'}
                    </p>
                  </div>

                  <div className="text-xs font-mono font-semibold text-slate-700">
                    <span className="mr-1 text-[10px] uppercase text-slate-400 lg:hidden">
                      NPSN:
                    </span>
                    {school.npsn || '—'}
                  </div>

                  <div>
                    <EducationLevelsList levels={school.educationLevels} />
                  </div>

                  <div>
                    <SchoolStatusBadge status={school.status} />
                  </div>

                  <div>
                    <SubscriptionStatusBadge
                      status={school.subscription?.status ?? null}
                      planName={school.subscription?.planName ?? null}
                    />
                  </div>

                  <div className="text-xs text-slate-500">
                    {formatPlatformDate(school.createdAt)}
                  </div>

                  <div className="lg:text-right">
                    <Link
                      href={`/platform/schools/${school.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                    >
                      <span>Detail</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {pagination.totalCount === 0
              ? '0 schools'
              : `Menampilkan ${pagination.rangeStart}–${pagination.rangeEnd} dari ${pagination.totalCount} sekolah`}
          </span>

          <div className="flex items-center gap-2">
            {pagination.hasPreviousPage ? (
              <Link
                href={buildSchoolsQueryHref({
                  q: filters.query,
                  status: filters.status,
                  page: pagination.page - 1,
                })}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-300">
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Sebelumnya</span>
              </span>
            )}

            <span className="px-2 text-[11px] font-bold text-slate-600">
              Halaman {pagination.page} dari {pagination.totalPages}
            </span>

            {pagination.hasNextPage ? (
              <Link
                href={buildSchoolsQueryHref({
                  q: filters.query,
                  status: filters.status,
                  page: pagination.page + 1,
                })}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span className="inline-flex cursor-not-allowed items-center gap-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-300">
                <span>Berikutnya</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </section>
    </PlatformShell>
  );
}
