import Link from 'next/link';
import { ArrowLeft, Building2, FileUp, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';

export default function PlatformSchoolsPage() {
  return (
    <PlatformShell activePath="/platform/schools">
      <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <Link href="/platform" className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900"><ArrowLeft className="h-3.5 w-3.5" /> Kembali ke overview</Link>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">Tenant management</p>
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Schools</h1>
          <p className="mt-2 text-sm text-slate-500">Kelola sekolah pelanggan dan status operasionalnya.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button disabled className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-400"><FileUp className="h-4 w-4" /> Import</button>
          <button disabled className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-slate-300 px-4 py-3 text-xs font-bold text-white"><Plus className="h-4 w-4" /> Tambah sekolah</button>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex w-full max-w-xl items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input disabled aria-label="Cari sekolah" placeholder="Cari nama sekolah, NPSN, atau kode sekolah..." className="w-full bg-transparent text-xs outline-none placeholder:text-slate-400" />
          </div>
          <button disabled className="inline-flex cursor-not-allowed items-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-bold text-slate-400"><SlidersHorizontal className="h-4 w-4" /> Filter status</button>
        </div>

        <div className="mt-5 overflow-hidden rounded-xl border border-slate-100">
          <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_1fr] gap-3 bg-slate-50 px-4 py-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 md:grid">
            <span>Nama sekolah</span><span>NPSN</span><span>Jenjang</span><span>Status</span><span>Terdaftar</span>
          </div>
          <div className="px-4 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400"><Building2 className="h-6 w-6" /></div>
            <p className="mt-4 text-sm font-extrabold text-slate-800">Belum ada sekolah terdaftar</p>
            <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500">Daftar tenant akan dimuat dari tabel schools setelah autentikasi Super Admin dan koneksi Supabase selesai. Tombol tambah sekolah sengaja belum aktif agar belum ada data yang dibuat tanpa audit dan validasi.</p>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-[10px] text-slate-400"><span>0 schools · preview only</span><span>Pagination akan aktif setelah data live terhubung</span></div>
      </section>
    </PlatformShell>
  );
}
