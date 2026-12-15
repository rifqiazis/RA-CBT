'use client';

import { useEffect } from 'react';
import { listOfflineSyncQueueItems } from '@/lib/offline/indexedDb';
import {
  broadcastOfflineQueueState,
  synchronizePendingOfflineQueue,
} from '@/lib/offline/syncEngine';

export function PwaRegistrar() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Non-HTTPS or restricted frame; IndexedDB offline mode still works
      });
    }

    const syncNowIfOnline = async () => {
      try {
        const queue = await listOfflineSyncQueueItems();
        const pending = queue.filter(
          (q) => q.status === 'pending_sync' || q.status === 'failed'
        );
        broadcastOfflineQueueState({
          pendingCount: pending.length,
          syncing: false,
        });

        if (pending.length > 0 && navigator.onLine) {
          await synchronizePendingOfflineQueue();
        }
      } catch {
        // IndexedDB unavailable in private sandbox
      }
    };

    syncNowIfOnline();

    const handleOnline = () => {
      synchronizePendingOfflineQueue().catch(() => {});
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  return null;
}
