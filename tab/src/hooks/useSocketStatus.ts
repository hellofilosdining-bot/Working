import { useEffect, useState } from 'react';
import { getSocket } from '@/src/lib/socket';

export type SocketStatus = 'connected' | 'reconnecting' | 'disconnected';

export function useSocketStatus(): SocketStatus {
  const [status, setStatus] = useState<SocketStatus>('disconnected');
  useEffect(() => {
    const socket = getSocket();
    if (socket.connected) setStatus('connected');
    const onConnect     = () => setStatus('connected');
    const onDisconnect  = () => setStatus('disconnected');
    const onAttempt     = () => setStatus('reconnecting');
    const onReconnect   = () => setStatus('connected');
    socket.on('connect',                   onConnect);
    socket.on('disconnect',                onDisconnect);
    socket.io.on('reconnect_attempt',      onAttempt);
    socket.io.on('reconnect',              onReconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect_attempt', onAttempt);
      socket.io.off('reconnect', onReconnect);
    };
  }, []);
  return status;
}
