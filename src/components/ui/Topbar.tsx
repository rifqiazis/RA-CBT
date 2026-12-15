'use client';

import React from 'react';
import { LogOut, Menu } from 'lucide-react';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';
import { OfflineStatusIndicator } from './OfflineStatusIndicator';

export interface TopbarProps {
  breadcrumbs?: BreadcrumbItem[];
  workspaceTitle: string;
  userDisplayName?: string | null;
  userSubtext?: string | null;
  statusPill?: React.ReactNode;
  showOfflineIndicator?: boolean;
  onOpenMobileMenu: () => void;
  onLogout?: () => void;
  logoutFormAction?: () => Promise<void>;
}

function computeInitials(name?: string | null): string {
  if (!name) return 'RA';
  const parts = name
    .replace(/@.*$/, '')
    .split(/[\s._-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function Topbar({
  breadcrumbs,
  workspaceTitle,
  userDisplayName,
  userSubtext,
  statusPill,
  showOfflineIndicator = true,
  onOpenMobileMenu,
  onLogout,
  logoutFormAction,
}: TopbarProps) {
  const initials = computeInitials(userDisplayName);

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          {breadcrumbs && breadcrumbs.length > 0 ? (
            <Breadcrumbs items={breadcrumbs} />
          ) : (
            <p className="truncate text-[11px] font-semibold text-slate-400">
              RA-CBT School
            </p>
          )}
          <p className="truncate text-sm font-extrabold text-slate-900">
            {workspaceTitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {showOfflineIndicator ? <OfflineStatusIndicator compact /> : null}
        {statusPill}

        {userDisplayName ? (
          <div className="hidden text-right md:block">
            <p className="max-w-[170px] truncate text-xs font-bold text-slate-900">
              {userDisplayName}
            </p>
            {userSubtext ? (
              <p className="max-w-[170px] truncate text-[10px] text-slate-500">
                {userSubtext}
              </p>
            ) : null}
          </div>
        ) : null}

        <div
          aria-hidden="true"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-950 text-xs font-bold text-white"
        >
          {initials}
        </div>

        {logoutFormAction ? (
          <form action={logoutFormAction}>
            <button
              type="submit"
              aria-label="Keluar akun"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </form>
        ) : onLogout ? (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar akun"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
