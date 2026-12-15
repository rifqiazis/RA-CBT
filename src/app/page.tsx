import React from 'react';
import Link from 'next/link';
import {
  BarChart3,
  CloudOff,
  FileImage,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { AuthPortalCard } from '@/components/auth/AuthPortalCard';
import { OfflineStatusIndicator } from '@/components/ui/OfflineStatusIndicator';

const FEATURES = [
  {
    icon: CloudOff,
    title: 'Offline-First Exam PWA',
    description:
      'Unduh paket soal terenkripsi saat online, kerjakan ujian penuh tanpa sinyal internet, dan sinkronkan otomatis saat jaringan pulih.',
  },
  {
    icon: ShieldCheck,
    title: 'Konsol Proktor & Isolasi Multi-Tenant',
    description:
      'Pemantauan kehadiran, pelanggaran, izin masuk ulang, dan sinkronisasi peserta secara terisolasi per sekolah melalui PostgreSQL RLS.',
  },
  {
    icon: FileImage,
    title: 'Soal Multi-Gambar & Rumus KaTeX',
    description:
      'Lampirkan ilustrasi sains, grafik geometri, dan rumus matematika responsif di batang soal maupun pilihan jawaban.',
  },
  {
    icon: BarChart3,
    title: 'Evaluasi Psikometrik & Rapor Pintar',
    description:
      'Hitung indeks kesukaran (P), daya pembeda (D), efektivitas pengecoh, dan capaian topik siswa secara otomatis di server.',
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-50 text-slate-900">
      {/* Top Navigation */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-sm font-black text-white shadow-sm">
              RA
            </div>
            <div>
              <p className="text-base font-black tracking-tight text-slate-950">
                RA-CBT <span className="text-sky-600">School</span>
              </p>
              <p className="hidden text-[11px] font-medium text-slate-500 sm:block">
                School Assessment &amp; Evaluation Platform
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <OfflineStatusIndicator />
            <Link
              href="/platform/login"
              className="hidden min-h-[38px] items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
            >
              Platform Console
            </Link>
          </div>
        </div>
      </header>

      {/* Main Two-Column SaaS Hero + Login Portal */}
      <main className="mx-auto my-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid items-center gap-8 lg:grid-cols-[1.15fr_0.95fr] lg:gap-12">
          {/* Left Column: Product Value Proposition */}
          <section className="space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
              <Sparkles aria-hidden="true" className="h-3.5 w-3.5 text-sky-600" />
              <span>SMP · SMA · SMK Assessment SaaS</span>
            </div>

            <div>
              <h1 className="text-3xl font-black tracking-tight text-slate-950 sm:text-4xl lg:text-[2.6rem] lg:leading-[1.12]">
                Platform Ujian Sekolah Modern yang Tetap Andal Meski Tanpa Internet.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Dirancang untuk operasional asesmen sekolah menengah Indonesia—menggabungkan
                keamanan multi-tenant, mode pengerjaan offline berbasis PWA, konsol pengawas
                ruang ujian, dan evaluasi psikometrik otomatis.
              </p>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
                >
                  <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-sky-300">
                    <Icon aria-hidden="true" className="h-4 w-4" />
                  </div>
                  <h2 className="text-xs font-extrabold text-slate-900 sm:text-sm">
                    {title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {/* Right Column: Unified Multi-Role Login Card */}
          <section aria-label="Portal autentikasi pengguna">
            <AuthPortalCard />
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-400 sm:flex-row sm:px-6">
          <span>
            © {new Date().getFullYear()} RA-CBT School · Platform Asesmen &amp; Evaluasi Sekolah
          </span>
          <div className="flex items-center gap-4">
            <Link href="/offline" className="hover:text-slate-700">
              Pemulihan Ujian Offline
            </Link>
            <Link href="/forgot-password" className="hover:text-slate-700">
              Bantuan Akses Akun
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
