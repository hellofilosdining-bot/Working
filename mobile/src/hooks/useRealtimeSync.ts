import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { getSocket } from '@/src/lib/socket';
import { useRestaurantContext } from '@/src/context/RestaurantContext';

// Wires up Socket.io event listeners and React Query cache invalidation.
// Also handles app background/foreground transitions for battery efficiency.
export function useRealtimeSync() {
  const { restaurantId } = useRestaurantContext();
  const qc = useQueryClient();
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    if (!restaurantId) return;

    const socket = getSocket();
    if (!socket.connected) socket.connect();

    const onOrdersUpdated = () => {
      qc.invalidateQueries({ queryKey: ['orders', restaurantId] });
    };
    const onInventoryUpdated = () => {
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
    };
    const onTablesUpdated = () => {
      qc.invalidateQueries({ queryKey: ['tables', restaurantId] });
    };
    // On reconnect flush everything — we may have missed events during outage
    const onReconnect = () => {
      qc.invalidateQueries({ queryKey: ['orders',        restaurantId] });
      qc.invalidateQueries({ queryKey: ['net-inventory', restaurantId] });
      qc.invalidateQueries({ queryKey: ['tables',        restaurantId] });
    };

    socket.on('orders-updated',    onOrdersUpdated);
    socket.on('inventory-updated', onInventoryUpdated);
    socket.on('tables-updated',    onTablesUpdated);
    socket.io.on('reconnect',      onReconnect);

    // Handle app going to background/foreground — disconnect to save battery,
    // reconnect when the app comes back to the foreground.
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && nextState === 'active') {
        // App foregrounded — reconnect and flush cache
        if (!socket.connected) socket.connect();
        onReconnect();
      } else if (nextState.match(/inactive|background/)) {
        // App backgrounded — disconnect gracefully
        socket.disconnect();
      }
      appState.current = nextState;
    });

    return () => {
      socket.off('orders-updated',    onOrdersUpdated);
      socket.off('inventory-updated', onInventoryUpdated);
      socket.off('tables-updated',    onTablesUpdated);
      socket.io.off('reconnect',      onReconnect);
      sub.remove();
    };
  }, [restaurantId, qc]);
}
