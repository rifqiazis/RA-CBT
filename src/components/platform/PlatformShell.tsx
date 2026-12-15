'use client';

import React from 'react';
import {
  Activity,
  Building2,
  CreditCard,
  LayoutDashboard,
  ReceiptText,
  Settings2,
  Sliders,
} from 'lucide-react';
import type { PlatformAdminActor } from '@/lib/platform/auth';
import { logoutPlatformAdminAction } from '@/app/platform/actions';
import { DashboardLayout, type WorkspaceNavItem } from '@/components/ui';

const PLATFORM_NAVIGATION: WorkspaceNavItem[] = [
  { href: '/platform', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/platform/schools', label: 'Schools', icon: Building2 },
  { href: '/platform/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { href: '/platform/plans', label: 'Plans & Pricing', icon: Settings2 },
  { href: '/platform/payments', label: 'Payments', icon: ReceiptText },
  { href: '/platform/audit', label: 'Audit Logs', icon: Activity },
  { href: '/platform/settings', label: 'System Settings', icon: Sliders },
];

export interface PlatformShellProps {
  children: React.ReactNode;
  activePath: string;
  admin?: PlatformAdminActor | null;
  connectionStatus?: 'connected' | 'unconfigured' | 'error';
}

export function PlatformShell({
  children,
  activePath,
  admin = null,
  connectionStatus = 'connected',
}: PlatformShellProps) {
  const badgeConfig =
    connectionStatus === 'connected'
      ? {
          label: 'Supabase Live · RLS Active',
          className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        }
      : connectionStatus === 'unconfigured'
        ? {
            label: 'Setup Required',
            className: 'border-amber-200 bg-amber-50 text-amber-700',
          }
        : {
            label: 'Connection Error',
            className: 'border-rose-200 bg-rose-50 text-rose-700',
          };

  return (
    <DashboardLayout
      workspaceLabel="Platform Console"
      workspaceTitle="Super Admin Operations"
      schoolOrOrgName="RA-CBT Global SaaS"
      activePath={activePath}
      navItems={PLATFORM_NAVIGATION}
      userDisplayName={admin?.fullName || admin?.email || null}
      userSubtext={admin?.email || 'Platform Super Admin'}
      showOfflineIndicator={false}
      statusPill={
        <span
          className={`hidden rounded-full border px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider sm:inline-flex ${badgeConfig.className}`}
        >
          {badgeConfig.label}
        </span>
      }
      logoutFormAction={admin ? logoutPlatformAdminAction : undefined}
      footerTitle="Platform Governance"
      footerDescription="Kelola tenant sekolah, paket langganan, pembayaran, dan jejak audit lintas platform dengan verifikasi server-side."
    >
      {children}
    </DashboardLayout>
  );
}
