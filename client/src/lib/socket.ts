import { io, Socket } from 'socket.io-client';
import { API_ORIGIN, getToken } from './api';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_ORIGIN || '/', {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      // Fresh Bearer token on every (re)connect — server accepts
      // handshake.auth.token before falling back to the cookie, so realtime
      // survives even where cross-site cookies are blocked.
      auth: (cb) => cb({ token: getToken() || undefined }),
    });
  }
  return socket;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
