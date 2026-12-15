import jwt from 'jsonwebtoken';
import { User } from '../models/user.js';

export function signToken(user) {
  return jwt.sign({ id: user._id.toString(), role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

function cookieOpts() {
  // Cross-origin (Vercel -> Render) cookies must be SameSite=None + Secure,
  // otherwise the browser silently drops the cookie on fetch/XHR and every
  // protected route 401s even though the user "logged in". Detect production
  // from any of the signals the hosts provide, not just NODE_ENV.
  const isProd =
    process.env.NODE_ENV === 'production' ||
    process.env.RENDER === 'true' ||
    !!process.env.RENDER ||
    (process.env.CLIENT_URL || '').split(',').some((u) => u.trim().startsWith('https://'));
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/',
  };
}

export function setAuthCookie(res, user) {
  res.cookie('token', signToken(user), {
    ...cookieOpts(),
    maxAge: 7 * 24 * 3600 * 1000,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie('token', cookieOpts());
}

function readToken(req) {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return h.slice(7);
  return req.cookies?.token || null;
}

// Attaches req.user when a valid token is present; never rejects.
export async function optionalAuth(req, _res, next) {
  try {
    const token = readToken(req);
    if (token) {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = await User.findById(payload.id).lean();
    }
  } catch { /* invalid/expired token -> anonymous */ }
  next();
}

export async function requireAuth(req, res, next) {
  try {
    const token = readToken(req);
    if (!token) return res.status(401).json({ message: 'Authentication required' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    if (user.banned) return res.status(403).json({ message: 'This account has been suspended' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired — please sign in again' });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}
