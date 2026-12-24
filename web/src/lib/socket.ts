import { io, Socket } from 'socket.io-client';

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000';

let socket: Socket | null = null;

// Module-level token store. Updated by SocketContext before connecting.
// Using the auth-callback form ensures the current token is sent on every
// (re)connection attempt — handles Supabase token refresh transparently.
let _authToken: string | null = null;

export function setSocketAuthToken(token: string | null): void {
  _authToken = token;
  // Sync auth onto an already-created socket so reconnects use the fresh token
  if (socket) {
    socket.auth = { token };
  }
}

// Returns the shared socket instance, creating it lazily.
// autoConnect: false — the SocketProvider drives connect/disconnect explicitly.
export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      // Callback form is re-evaluated before each connection attempt,
      // so token refresh is picked up without recreating the socket.
      auth: (cb) => cb({ token: _authToken }),
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10_000,
      transports: ['websocket', 'polling'],
    });
  }
  return socket;
}
