import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '@/src/lib/socket';
import { useRestaurantContext } from '@/src/context/RestaurantContext';

export function useRealtimeSync() {
  const { restaurantId } = useRestaurantContext();
  const qc = useQueryClient();
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    if (!restaurantId) return;

    const socket = getSocket();
    if (!socket.connected) socket.connect();

    const flush = () => {
      qc.invalidateQueries({ queryKey: ['orders',        restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
      qc.invalidateQueries({ queryKey: ['tables',        restaurantId] });
    };

    socket.on('orders-updated',    () => qc.invalidateQueries({ queryKey: ['orders',        restaurantId] }));
    socket.on('inventory-updated', () => qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] }));
    socket.on('tables-updated',    () => qc.invalidateQueries({ queryKey: ['tables',        restaurantId] }));
    socket.io.on('reconnect', flush);

    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        if (!socket.connected) socket.connect();
        flush();
      } else if (next.match(/inactive|background/)) {
        socket.disconnect();
      }
      appState.current = next;
    });

    return () => {
      socket.off('orders-updated');
      socket.off('inventory-updated');
      socket.off('tables-updated');
      socket.io.off('reconnect', flush);
      sub.remove();
    };
  }, [restaurantId, qc]);
}
