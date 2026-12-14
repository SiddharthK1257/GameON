import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';
import Notification from '../models/notification.js';

let io = null;
// userId -> Set<socketId>
const online = new Map();

export function initRealtime(server) {
  const origins = (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean);
  io = new Server(server, {
    cors: { origin: origins, credentials: true },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.cookie?.match(/token=([^;]+)/)?.[1];
      if (!token) return next(new Error('unauthorized'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.userId = payload.id;
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const uid = socket.userId;
    if (!online.has(uid)) online.set(uid, new Set());
    online.get(uid).add(socket.id);

    socket.join(`user:${uid}`);

    // direct + group chat rooms
    socket.on('conversation:join', (conversationId) => {
      socket.join(`conv:${conversationId}`);
    });
    socket.on('conversation:leave', (conversationId) => {
      socket.leave(`conv:${conversationId}`);
    });

    socket.on('typing:start', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId: uid, typing: true });
    });
    socket.on('typing:stop', ({ conversationId }) => {
      socket.to(`conv:${conversationId}`).emit('typing', { conversationId, userId: uid, typing: false });
    });

    // presence
    io.emit('presence:sync', Array.from(online.keys()));

    socket.on('disconnect', () => {
      const set = online.get(uid);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          online.delete(uid);
          User.updateOne({ _id: uid }, { lastActiveAt: new Date() }).catch(() => {});
        }
      }
      io.emit('presence:sync', Array.from(online.keys()));
    });
  });

  return io;
}

export function isOnline(userId) {
  return online.has(String(userId));
}

export function onlineUserIds() {
  return Array.from(online.keys());
}

export function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

export function emitToConversation(conversationId, event, payload) {
  if (io) io.to(`conv:${conversationId}`).emit(event, payload);
}

// Creates a DB notification and pushes it in realtime if the recipient is online.
export async function notify(userId, { type, title, body, link, meta }) {
  const n = await Notification.create({ user: userId, type, title, body, link, meta });
  emitToUser(String(userId), 'notification:new', {
    id: n._id,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    createdAt: n.createdAt,
  });
  return n;
}
