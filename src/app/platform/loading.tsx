import { PlatformShell } from '@/components/platform/PlatformShell';

export default function PlatformOverviewLoading() {
  return (
    <PlatformShell activePath="/platform">
      <div aria-busy="true" aria-label="Memuat metrik platform" className="animate-pulse">
        <div className="mb-7 space-y-2.5">
          <div className="h-3 w-28 rounded bg-slate-200" />
          <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-200" />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <div className="h-3.5 w-32 rounded bg-slate-200" />
                <div className="h-9 w-9 rounded-xl bg-slate-100" />
              </div>
              <div className="mt-5 h-8 w-20 rounded bg-slate-200" />
              <div className="mt-2.5 h-3 w-40 rounded bg-slate-100" />
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-5 xl:grid-cols-2">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="h-4 w-40 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-56 rounded bg-slate-100" />
              <div className="mt-5 space-y-3">
                {Array.from({ length: 4 }).map((__, rowIdx) => (
                  <div key={rowIdx} className="h-14 rounded-xl bg-slate-50" />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </PlatformShell>
  );
}
