import { PlatformShell } from '@/components/platform/PlatformShell';

export default function PlatformSchoolDetailLoading() {
  return (
    <PlatformShell activePath="/platform/schools">
      <div aria-busy="true" aria-label="Memuat detail sekolah" className="animate-pulse">
        <div className="mb-7 space-y-2.5">
          <div className="h-3 w-36 rounded bg-slate-200" />
          <div className="h-8 w-72 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-64 max-w-full rounded bg-slate-100" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="h-3.5 w-28 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-16 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-36 rounded bg-slate-100" />
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          <div className="h-64 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" />
          <div className="h-64 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" />
        </div>
      </div>
    </PlatformShell>
  );
}
