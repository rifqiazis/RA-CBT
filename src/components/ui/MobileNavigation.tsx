'use client';

import React, { useEffect, useId, useRef } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { isWorkspaceNavActive, type WorkspaceNavItem } from './Sidebar';

export interface MobileNavigationProps {
  open: boolean;
  onClose: () => void;
  workspaceLabel: string;
  schoolOrOrgName?: string;
  activePath: string;
  items: WorkspaceNavItem[];
}

export function MobileNavigation({
  open,
  onClose,
  workspaceLabel,
  schoolOrOrgName,
  activePath,
  items,
}: MobileNavigationProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (open) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          dialogRef.current.close();
        }
      }}
      className="m-0 h-[100svh] max-h-none w-[min(19rem,84vw)] max-w-none border-r border-slate-200 bg-white p-0 text-slate-900 shadow-2xl lg:hidden"
    >
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between border-b border-slate-100 px-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-xs font-black text-white">
              RA
            </div>
            <div>
              <p id={titleId} className="text-sm font-black text-slate-950">
                RA-CBT School
              </p>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700">
                {workspaceLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup menu navigasi"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {schoolOrOrgName ? (
          <div className="mx-3 mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-[10px] font-bold uppercase text-slate-400">Tenant</p>
            <p className="truncate text-xs font-bold text-slate-800">{schoolOrOrgName}</p>
          </div>
        ) : null}

        <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Mobile navigation">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isWorkspaceNavActive(activePath, item);

            if (item.disabled) {
              return (
                <div
                  key={item.href}
                  aria-disabled="true"
                  className="flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-400"
                >
                  <Icon aria-hidden="true" className="h-4 w-4 text-slate-300" />
                  <span>{item.label}</span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => dialogRef.current?.close()}
                className={
                  active
                    ? 'flex min-h-[44px] items-center gap-3 rounded-xl bg-slate-950 px-3 py-2.5 text-xs font-bold text-white'
                    : 'flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100'
                }
              >
                <Icon
                  aria-hidden="true"
                  className={`h-4 w-4 ${active ? 'text-sky-300' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
                {item.badge ? (
                  <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {item.badge}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>
    </dialog>
  );
}
