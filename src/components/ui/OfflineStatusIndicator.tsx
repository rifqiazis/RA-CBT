'use client';

import React, { useEffect, useState } from 'react';
import { CloudOff, RefreshCw, Wifi } from 'lucide-react';

export interface OfflineQueueBroadcastDetail {
  pendingCount: number;
  syncing: boolean;
  lastError?: string | null;
}

export interface OfflineStatusIndicatorProps {
  pendingSyncCount?: number;
  isSyncing?: boolean;
  onTriggerSync?: () => void;
  compact?: boolean;
}

export function OfflineStatusIndicator({
  pendingSyncCount: externalPending,
  isSyncing: externalSyncing,
  onTriggerSync,
  compact = false,
}: OfflineStatusIndicatorProps) {
  const [isOnline, setIsOnline] = useState(true);
  const [broadcastPending, setBroadcastPending] = useState(0);
  const [broadcastSyncing, setBroadcastSyncing] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleQueueEvent = (event: Event) => {
      const custom = event as CustomEvent<OfflineQueueBroadcastDetail>;
      if (custom.detail) {
        setBroadcastPending(custom.detail.pendingCount ?? 0);
        setBroadcastSyncing(Boolean(custom.detail.syncing));
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('racbt:offline-queue-updated', handleQueueEvent);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('racbt:offline-queue-updated', handleQueueEvent);
    };
  }, []);

  const pendingCount = externalPending ?? broadcastPending;
  const syncing = externalSyncing ?? broadcastSyncing;

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="network-status-indicator"
        data-network-state="offline"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-900"
      >
        <CloudOff aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
        <span>Offline{pendingCount > 0 ? ` · ${pendingCount} Antrean` : ''}</span>
      </div>
    );
  }

  if (syncing) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="network-status-indicator"
        data-network-state="syncing"
        className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-extrabold text-sky-800"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 animate-spin text-sky-600" />
        <span>Menyinkronkan ({pendingCount})...</span>
      </div>
    );
  }

  if (pendingCount > 0) {
    return (
      <button
        type="button"
        onClick={onTriggerSync}
        data-testid="network-status-indicator"
        data-network-state="pending-sync"
        title="Klik untuk menyinkronkan jawaban yang tertunda"
        className="inline-flex min-h-[30px] items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[11px] font-extrabold text-amber-900 transition hover:bg-amber-100"
      >
        <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-amber-700" />
        <span>Pending Sync ({pendingCount})</span>
      </button>
    );
  }

  return (
    <div
      role="status"
      data-testid="network-status-indicator"
      data-network-state="online"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"
    >
      <Wifi aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
      {!compact && <span>Online</span>}
    </div>
  );
}
