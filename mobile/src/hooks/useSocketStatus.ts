import { useEffect, useState } from 'react';
import { getSocket } from '@/src/lib/socket';

export type SocketStatus = 'connected' | 'reconnecting' | 'disconnected';

export function useSocketStatus(): SocketStatus {
  const [status, setStatus] = useState<SocketStatus>('disconnected');

  useEffect(() => {
    const socket = getSocket();

    const onConnect    = () => setStatus('connected');
    const onDisconnect = () => setStatus('disconnected');
    const onReconnecting = () => setStatus('reconnecting');
    const onReconnect  = () => setStatus('connected');

    if (socket.connected) setStatus('connected');

    socket.on('connect',       onConnect);
    socket.on('disconnect',    onDisconnect);
    socket.io.on('reconnect_attempt', onReconnecting);
    socket.io.on('reconnect',  onReconnect);

    return () => {
      socket.off('connect',    onConnect);
      socket.off('disconnect', onDisconnect);
      socket.io.off('reconnect_attempt', onReconnecting);
      socket.io.off('reconnect', onReconnect);
    };
  }, []);

  return status;
}
