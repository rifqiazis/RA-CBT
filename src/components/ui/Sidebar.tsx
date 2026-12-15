import React from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ShieldCheck } from 'lucide-react';

export interface WorkspaceNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: string;
  disabled?: boolean;
  exact?: boolean;
}

export interface SidebarProps {
  workspaceLabel: string;
  schoolOrOrgName?: string;
  activePath: string;
  items: WorkspaceNavItem[];
  footerTitle?: string;
  footerDescription?: string;
}

export function isWorkspaceNavActive(
  activePath: string,
  item: WorkspaceNavItem
): boolean {
  if (item.exact) {
    return activePath === item.href;
  }
  return activePath === item.href || activePath.startsWith(`${item.href}/`);
}

export function Sidebar({
  workspaceLabel,
  schoolOrOrgName,
  activePath,
  items,
  footerTitle = 'RA-CBT Assessment Cloud',
  footerDescription = 'Platform asesmen multi-tenant SMP, SMA, dan SMK dengan proteksi RLS & mode offline.',
}: SidebarProps) {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-slate-200/90 bg-white lg:flex lg:flex-col">
      <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white shadow-sm">
          RA
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-black tracking-tight text-slate-950">
            RA-CBT School
          </p>
          <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-700">
            {workspaceLabel}
          </p>
        </div>
      </div>

      {schoolOrOrgName ? (
        <div className="mx-3 mt-4 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Tenant Aktif
          </p>
          <p className="truncate text-xs font-extrabold text-slate-800">
            {schoolOrOrgName}
          </p>
        </div>
      ) : null}

      <div className="px-4 pb-1.5 pt-5">
        <p className="px-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">
          Navigasi
        </p>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3" aria-label="Sidebar navigation">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isWorkspaceNavActive(activePath, item);

          if (item.disabled) {
            return (
              <div
                key={item.href}
                aria-disabled="true"
                className="flex min-h-[40px] cursor-not-allowed items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-400"
              >
                <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-300" />
                <span className="truncate">{item.label}</span>
                {item.badge ? (
                  <span className="ml-auto rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                    {item.badge}
                  </span>
                ) : null}
              </div>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={
                active
                  ? 'flex min-h-[40px] items-center gap-2.5 rounded-xl bg-slate-950 px-3 py-2 text-xs font-bold text-white shadow-sm transition'
                  : 'flex min-h-[40px] items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-950'
              }
            >
              <Icon
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 ${
                  active ? 'text-sky-300' : 'text-slate-400'
                }`}
              />
              <span className="truncate">{item.label}</span>
              {item.badge ? (
                <span
                  className={`ml-auto rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    active
                      ? 'bg-white/15 text-sky-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {item.badge}
                </span>
              ) : active ? (
                <span
                  aria-hidden="true"
                  className="ml-auto h-1.5 w-1.5 rounded-full bg-sky-300"
                />
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="m-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
        <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
        </div>
        <p className="text-xs font-extrabold text-slate-800">{footerTitle}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          {footerDescription}
        </p>
      </div>
    </aside>
  );
}
