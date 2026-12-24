'use client';
import { useState, useEffect } from 'react';
import { getSocket } from '@/lib/socket';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useAuth } from '@/context/AuthContext';

export type SocketStatus = 'connected' | 'disconnected' | 'reconnecting';

/**
 * Returns the current Socket.io connection status.
 * Only reports a meaningful status when the user is authenticated
 * and has an active restaurant — avoids false "disconnected" flashes
 * on the login page or before the restaurant context is ready.
 */
export function useSocketStatus(): SocketStatus {
  const { session } = useAuth();
  const { restaurantId } = useRestaurantContext();
  const [status, setStatus] = useState<SocketStatus>('disconnected');

  useEffect(() => {
    if (!session || !restaurantId) return;

    const socket = getSocket();

    // Sync with current state immediately
    if (socket.connected) {
      setStatus('connected');
    }

    const onConnect      = () => setStatus('connected');
    const onDisconnect   = () => setStatus('disconnected');
    const onReconnecting = () => setStatus('reconnecting');
    const onError        = () => setStatus('disconnected');

    socket.on('connect',       onConnect);
    socket.on('disconnect',    onDisconnect);
    socket.on('reconnect_attempt', onReconnecting);
    socket.on('connect_error', onError);

    return () => {
      socket.off('connect',           onConnect);
      socket.off('disconnect',        onDisconnect);
      socket.off('reconnect_attempt', onReconnecting);
      socket.off('connect_error',     onError);
    };
  }, [session, restaurantId]);

  return status;
}
