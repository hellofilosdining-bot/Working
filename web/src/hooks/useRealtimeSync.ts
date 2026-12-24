'use client';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '@/lib/socket';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { enableNotificationSound, playNotificationSound } from '@/lib/notificationSound';

// Subscribes to server-sent events for the active restaurant and invalidates
// the relevant React Query caches, triggering background refetches.
// Cleanup is guaranteed: named handler references are passed to socket.off().
export function useRealtimeSync() {
  const { restaurantId } = useRestaurantContext();
  const qc = useQueryClient();

  useEffect(() => {
    if (!restaurantId) return;

    const socket = getSocket();
    const unlockNotificationSound = () => {
      void enableNotificationSound().catch((error: unknown) => {
        console.warn('[notifications] unable to enable sound', error);
      });
    };

    const onOrdersUpdated = () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    };

    const onInventoryUpdated = () => {
      qc.invalidateQueries({ queryKey: ['net-inventory',    restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-items',  restaurantId] });
      qc.invalidateQueries({ queryKey: ['raw-batches',      restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-logs',   restaurantId] });
    };

    const onTablesUpdated = () => {
      qc.invalidateQueries({ queryKey: ['tables', restaurantId] });
    };

    const onNotificationCreated = (notification?: { type?: string }) => {
      qc.invalidateQueries({ queryKey: ['notifications'] });
      qc.invalidateQueries({ queryKey: ['notifications-unread'] });
      if (notification?.type !== 'new_order') {
        void playNotificationSound().catch((error: unknown) => {
          console.warn('[notifications] unable to play sound', error);
        });
      }
    };

    // On reconnect, flush all operational data — we may have missed events during
    // the outage (order status changes, inventory deductions, table updates).
    const onReconnect = () => {
      qc.invalidateQueries({ queryKey: ['orders',          restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory',   restaurantId] });
      qc.invalidateQueries({ queryKey: ['inventory-items', restaurantId] });
      qc.invalidateQueries({ queryKey: ['tables',          restaurantId] });
    };

    socket.on('orders-updated',    onOrdersUpdated);
    socket.on('inventory-updated', onInventoryUpdated);
    socket.on('tables-updated',    onTablesUpdated);
    socket.on('notification-created', onNotificationCreated);
    socket.io.on('reconnect',      onReconnect);
    window.addEventListener('pointerdown', unlockNotificationSound);
    window.addEventListener('keydown', unlockNotificationSound);

    return () => {
      socket.off('orders-updated',    onOrdersUpdated);
      socket.off('inventory-updated', onInventoryUpdated);
      socket.off('tables-updated',    onTablesUpdated);
      socket.off('notification-created', onNotificationCreated);
      socket.io.off('reconnect',      onReconnect);
      window.removeEventListener('pointerdown', unlockNotificationSound);
      window.removeEventListener('keydown', unlockNotificationSound);
    };
  }, [restaurantId, qc]);
}
