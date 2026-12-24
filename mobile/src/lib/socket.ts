import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

let socket: Socket | null = null;
let _authToken: string | null = null;

export function setSocketAuthToken(token: string | null): void {
  _authToken = token;
  if (socket) socket.auth = { token };
}

// Lazily created, singleton. autoConnect:false — SocketProvider drives connect.
export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      // Callback re-evaluated before each (re)connection — handles token refresh.
      auth: (cb) => cb({ token: _authToken }),
      reconnection: true,
      reconnectionAttempts: 20,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      // WebSocket first; fall back to polling if WS is blocked on the network.
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}

export function destroySocket(): void {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
