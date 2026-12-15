import { PlatformShell } from '@/components/platform/PlatformShell';

export default function PlatformSchoolsLoading() {
  return (
    <PlatformShell activePath="/platform/schools">
      <div aria-busy="true" aria-label="Memuat daftar sekolah" className="animate-pulse">
        <div className="mb-7 space-y-2.5">
          <div className="h-3 w-32 rounded bg-slate-200" />
          <div className="h-8 w-52 rounded-lg bg-slate-200" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-200" />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:justify-between">
            <div className="h-10 w-full max-w-xl rounded-xl bg-slate-100" />
            <div className="flex gap-2">
              <div className="h-10 w-36 rounded-xl bg-slate-100" />
              <div className="h-10 w-24 rounded-xl bg-slate-200" />
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-14 rounded-xl bg-slate-50" />
            ))}
          </div>
        </div>
      </div>
    </PlatformShell>
  );
}
