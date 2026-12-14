import Link from 'next/link';
import { Activity, ArrowUpRight, Building2, CreditCard, LayoutDashboard, ReceiptText, Settings2, ShieldCheck, Sparkles } from 'lucide-react';

const navigation = [
  { href: '/platform', label: 'Overview', icon: LayoutDashboard },
  { href: '/platform/schools', label: 'Schools', icon: Building2 },
  { href: '/platform/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { href: '/platform/plans', label: 'Plans & Limits', icon: Settings2 },
  { href: '/platform/payments', label: 'Payments', icon: ReceiptText },
  { href: '/platform/audit', label: 'Audit Logs', icon: Activity },
];

export function PlatformShell({ children, activePath }: { children: React.ReactNode; activePath: string }) {
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-950 text-sm font-black text-white">RA</div>
          <div>
            <p className="text-base font-black tracking-tight">RA-CBT</p>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">Platform Console</p>
          </div>
        </div>
        <div className="px-4 pb-2 pt-6">
          <p className="px-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-400">Workspace</p>
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = activePath === href;
            return (
              <Link
                key={href}
                href={href}
                className={active ? 'flex items-center gap-3 rounded-xl bg-slate-950 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition' : 'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950'}
              >
                <Icon className={active ? 'h-4 w-4 text-sky-300' : 'h-4 w-4 text-slate-400'} />
                {label}
                {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-sky-300" />}
              </Link>
            );
          })}
        </nav>
        <div className="m-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700"><ShieldCheck className="h-4 w-4" /></div>
          <p className="text-xs font-bold text-slate-800">Platform operations</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">Kelola sekolah, lisensi, pembayaran, dan aktivitas platform dari satu tempat.</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-7">
          <div>
            <p className="text-xs font-semibold text-slate-400">RA-CBT / Platform</p>
            <p className="text-sm font-extrabold text-slate-900">Super Admin Console</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 sm:inline-flex">Preview · Not connected</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">RA</div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] p-4 sm:p-7">
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="text-xs font-extrabold text-amber-900">Dashboard preview</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-800">Ini kerangka antarmuka. Data sekolah, langganan, dan pembayaran belum terhubung ke Supabase. Autentikasi Super Admin dan query live wajib selesai sebelum digunakan untuk operasional.</p>
            </div>
          </div>
          {children}
          <footer className="mt-10 flex flex-col gap-2 border-t border-slate-200 py-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} RA-CBT · School Assessment Platform</span>
            <span className="flex items-center gap-1">Built for SMP · SMA · SMK <ArrowUpRight className="h-3 w-3" /></span>
          </footer>
        </main>
      </div>
    </div>
  );
}
