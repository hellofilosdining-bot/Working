'use client';
import { createContext, useContext, useEffect } from 'react';
import { getSocket, setSocketAuthToken } from '@/lib/socket';
import { useRestaurantContext } from '@/context/RestaurantContext';
import { useAuth } from '@/context/AuthContext';

// Context value is intentionally empty — consumers use getSocket() directly.
// The provider's sole job is managing the connection lifecycle.
const SocketContext = createContext<null>(null);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const { restaurantId } = useRestaurantContext();

  // Connect and join the restaurant room whenever session or restaurantId changes.
  useEffect(() => {
    if (!session || !restaurantId) return;

    // Set the JWT before connecting so the server-side auth middleware
    // can verify the token during the socket handshake.
    setSocketAuthToken(session.access_token);

    const socket = getSocket();

    const handleConnect = () => {
      socket.emit('join-restaurant', restaurantId);
    };

    // Auth failures during (re)connect surface here. The most common cause is
    // a Supabase token refresh that hasn't propagated yet — the next automatic
    // reconnect attempt will carry the refreshed token.
    const handleConnectError = (err: Error) => {
      console.warn('[socket] connection error:', err.message);
    };

    socket.on('connect',       handleConnect);
    socket.on('connect_error', handleConnectError);

    if (socket.connected) {
      // Already connected — just switch rooms.
      socket.emit('join-restaurant', restaurantId);
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect',       handleConnect);
      socket.off('connect_error', handleConnectError);
    };
  }, [session, restaurantId]);

  // Clear the token and disconnect when the user signs out.
  useEffect(() => {
    if (!session) {
      setSocketAuthToken(null);
      const socket = getSocket();
      if (socket.connected) socket.disconnect();
    }
  }, [session]);

  return (
    <SocketContext.Provider value={null}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocketContext() {
  return useContext(SocketContext);
}
