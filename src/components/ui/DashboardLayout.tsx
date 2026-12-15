'use client';

import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Sidebar, type WorkspaceNavItem } from './Sidebar';
import { MobileNavigation } from './MobileNavigation';
import { Topbar } from './Topbar';
import type { BreadcrumbItem } from './Breadcrumbs';

export interface DashboardLayoutProps {
  workspaceLabel: string;
  workspaceTitle: string;
  schoolOrOrgName?: string;
  activePath: string;
  navItems: WorkspaceNavItem[];
  breadcrumbs?: BreadcrumbItem[];
  userDisplayName?: string | null;
  userSubtext?: string | null;
  statusPill?: React.ReactNode;
  showOfflineIndicator?: boolean;
  onLogout?: () => void;
  logoutFormAction?: () => Promise<void>;
  footerTitle?: string;
  footerDescription?: string;
  children: React.ReactNode;
}

export function DashboardLayout({
  workspaceLabel,
  workspaceTitle,
  schoolOrOrgName,
  activePath,
  navItems,
  breadcrumbs,
  userDisplayName,
  userSubtext,
  statusPill,
  showOfflineIndicator = true,
  onLogout,
  logoutFormAction,
  footerTitle,
  footerDescription,
  children,
}: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        workspaceLabel={workspaceLabel}
        schoolOrOrgName={schoolOrOrgName}
        activePath={activePath}
        items={navItems}
        footerTitle={footerTitle}
        footerDescription={footerDescription}
      />

      <MobileNavigation
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        workspaceLabel={workspaceLabel}
        schoolOrOrgName={schoolOrOrgName}
        activePath={activePath}
        items={navItems}
      />

      <div className="lg:pl-64">
        <Topbar
          breadcrumbs={breadcrumbs}
          workspaceTitle={workspaceTitle}
          userDisplayName={userDisplayName}
          userSubtext={userSubtext}
          statusPill={statusPill}
          showOfflineIndicator={showOfflineIndicator}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onLogout={onLogout}
          logoutFormAction={logoutFormAction}
        />

        <main className="mx-auto w-full max-w-[1440px] px-3 py-5 sm:px-6 sm:py-7">
          {children}
          <footer className="mt-12 flex flex-col gap-2 border-t border-slate-200/80 py-5 text-[11px] text-slate-400 sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} RA-CBT School · Multi-Tenant Assessment SaaS</span>
            <span className="inline-flex items-center gap-1">
              SMP · SMA · SMK <ArrowUpRight aria-hidden="true" className="h-3 w-3" />
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
