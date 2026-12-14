import Link from 'next/link';
import { Activity, ArrowRight, ArrowUpRight, Building2, CircleDollarSign, Clock3, CreditCard, GraduationCap, Plus, ShieldAlert, Users } from 'lucide-react';
import { PlatformShell } from '@/components/platform/PlatformShell';

const metrics = [
  { label: 'Total schools', value: '—', note: 'Menunggu koneksi database', icon: Building2 },
  { label: 'Active subscriptions', value: '—', note: 'Menunggu koneksi database', icon: CreditCard },
  { label: 'Registered students', value: '—', note: 'Menunggu koneksi database', icon: GraduationCap },
  { label: 'Revenue this month', value: '—', note: 'Billing belum diaktifkan', icon: CircleDollarSign },
];

const setupSteps = [
  { number: '01', title: 'Connect Supabase', description: 'Buat project staging, pasang environment variables, dan jalankan migrasi database awal.', status: 'Next' },
  { number: '02', title: 'Provision platform admin', description: 'Buat akun operator RA-CBT dan daftarkan user ID-nya ke tabel platform_admins.', status: 'Queued' },
  { number: '03', title: 'Connect live metrics', description: 'Ambil jumlah sekolah, status subscription, siswa, pembayaran, dan aktivitas dari database.', status: 'Queued' },
];

export default function PlatformOverviewPage() {
  return (
    <PlatformShell activePath="/platform">
      <div className="mb-7 flex flex-col justify-between gap-4 xl:flex-row xl:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">Platform overview</p>
          <h1 className="text-2xl font-black tracking-tight text-slate-950 sm:text-3xl">Selamat datang di RA-CBT Console</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">Pusat kendali untuk mengelola sekolah pelanggan, paket berlangganan, dan operasional platform.</p>
        </div>
        <Link href="/platform/schools" className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800">
          <Plus className="h-4 w-4" /> Tambah sekolah
        </Link>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {metrics.map(({ label, value, note, icon: Icon }) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">{label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Icon className="h-4 w-4" /></span>
            </div>
            <p className="mt-5 text-3xl font-black tracking-tight text-slate-300">{value}</p>
            <p className="mt-2 text-[11px] text-slate-400">{note}</p>
          </article>
        ))}
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div><h2 className="text-sm font-extrabold text-slate-900">Getting started</h2><p className="mt-1 text-xs text-slate-500">Tiga langkah awal sebelum dashboard memakai data operasional.</p></div>
            <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-[10px] font-bold text-sky-700">Foundation</span>
          </div>
          <div className="mt-5 space-y-4">
            {setupSteps.map((step, index) => (
              <div key={step.number} className="flex gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[11px] font-black text-slate-500">{step.number}</div>
                <div className="min-w-0 flex-1 border-b border-slate-100 pb-4 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-extrabold text-slate-800">{step.title}</p>
                    <span className={index === 0 ? 'rounded-full bg-sky-50 px-2 py-0.5 text-[9px] font-bold text-sky-700' : 'rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold text-slate-500'}>{step.status}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">{step.description}</p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-sky-300"><ShieldAlert className="h-5 w-5" /></div>
          <h2 className="mt-4 text-sm font-extrabold">Security before launch</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">Dashboard ini akan memuat data lintas sekolah. Karena itu, akses Super Admin wajib diverifikasi di server, bukan hanya dengan menyembunyikan menu di browser.</p>
          <ul className="mt-4 space-y-2 text-[11px] text-slate-300">
            <li className="flex gap-2"><span className="text-sky-300">✓</span> Role dari tabel platform_admins</li>
            <li className="flex gap-2"><span className="text-sky-300">✓</span> RLS aktif untuk seluruh tabel</li>
            <li className="flex gap-2"><span className="text-sky-300">✓</span> Service role hanya di server</li>
            <li className="flex gap-2"><span className="text-sky-300">✓</span> Audit trail untuk tindakan sensitif</li>
          </ul>
          <div className="mt-5 border-t border-white/10 pt-4 text-[10px] text-slate-400">Status: UI preview only · Do not use for live school administration</div>
        </article>
      </section>

      <section className="mt-6 grid gap-5 xl:grid-cols-2">
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div><h2 className="text-sm font-extrabold text-slate-900">Recent schools</h2><p className="mt-1 text-xs text-slate-500">Daftar sekolah akan tampil setelah Supabase terhubung.</p></div>
            <Link href="/platform/schools" className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900">Kelola <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center">
            <Building2 className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-3 text-xs font-bold text-slate-600">Belum ada data sekolah</p>
            <p className="mt-1 text-[11px] text-slate-400">Data nyata belum tersedia pada mode preview.</p>
          </div>
        </article>
        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div><h2 className="text-sm font-extrabold text-slate-900">Platform activity</h2><p className="mt-1 text-xs text-slate-500">Audit log dan event sistem.</p></div>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-5 space-y-3">
            {[
              { icon: Clock3, title: 'Audit log integration', desc: 'Aktivitas admin lintas sekolah', state: 'Menunggu database' },
              { icon: Users, title: 'School onboarding', desc: 'Pendaftaran dan aktivasi sekolah', state: 'Belum diaktifkan' },
              { icon: ArrowUpRight, title: 'Billing events', desc: 'Pembayaran dan status lisensi', state: 'Tahap berikutnya' },
            ].map(({ icon: Icon, title, desc, state }) => (
              <div key={title} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-500 shadow-sm"><Icon className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1"><p className="text-xs font-bold text-slate-800">{title}</p><p className="mt-0.5 text-[10px] text-slate-500">{desc}</p></div>
                <span className="text-right text-[9px] font-semibold text-slate-400">{state}</span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </PlatformShell>
  );
}
