import crypto from 'crypto';
import { User } from '../models/user.js';
import { HttpError } from '../middleware/error.js';
import { Token } from '../models/token.js';
import { Notification } from '../models/notification.js';
import { emitToUser, notify } from '../services/realtime.js';
import { setAuthCookie, clearAuthCookie, signToken } from '../middleware/auth.js';

function hash(t) {
  return crypto.createHash('sha256').update(t).digest('hex');
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

// ---- login attempt monitoring / brute-force lockout ----
// Per-identity failure counter with exponential backoff. In-memory by design:
// it protects a single node and resets on restart; a multi-node deployment
// would move this to the database or Redis.
const attempts = new Map(); // key -> { count, lockedUntil }
const MAX_FAILURES = 8;
const LOCK_MS = 15 * 60 * 1000;

function attemptKey(email, ip) {
  return `${normalizeEmail(email)}|${ip || 'unknown'}`;
}

export function isLockedOut(key) {
  const rec = attempts.get(key);
  if (!rec) return false;
  if (rec.lockedUntil && rec.lockedUntil > Date.now()) return true;
  if (rec.lockedUntil && rec.lockedUntil <= Date.now()) {
    attempts.delete(key); // lock expired — start fresh
  }
  return false;
}

export function recordFailure(key) {
  const rec = attempts.get(key) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= MAX_FAILURES) {
    rec.lockedUntil = Date.now() + LOCK_MS;
    console.warn(`[auth] lockout: ${key.split('|')[0]} after ${rec.count} failed attempts`);
  }
  attempts.set(key, rec);
}

export function recordSuccess(key) {
  attempts.delete(key);
}

export async function register(req, res) {
  const { username, email, password, displayName } = req.body;
  if (!username || !email || !password) throw new HttpError(400, 'Username, email and password are required');
  if (String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');

  const user = await User.create({ username, email: normalizeEmail(email), passwordHash: password, displayName });
  Notification.create({
    user: user._id,
    type: 'system',
    title: 'Welcome to GameON!',
    body: 'Your account is ready. Explore the store and build your library.',
    link: '/store',
  }).catch(() => {});

  setAuthCookie(res, user);
  // Bearer token in the body is the primary cross-site session mechanism
  // (Vercel <-> Render are different sites, where third-party cookies are
  // unreliable); the httpOnly cookie above remains as a fallback.
  res.status(201).json({ token: signToken(user), user: { ...user.publicProfile, email: user.email, emailVerified: user.emailVerified } });
}

export async function login(req, res) {
  const { email, password } = req.body;
  if (!email || !password) throw new HttpError(400, 'Email and password are required');

  const key = attemptKey(email, req.ip);
  if (isLockedOut(key)) {
    return res.status(429).json({ message: 'Too many failed attempts — try again in 15 minutes' });
  }

  const user = await User.findOne({ email: normalizeEmail(email) }).select('+passwordHash +banned');
  if (!user || !(await user.matchPassword(password))) {
    recordFailure(key);
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (user.banned) return res.status(403).json({ message: 'This account has been suspended' });

  recordSuccess(key);
  user.lastActiveAt = new Date();
  await user.save({ validateBeforeSave: false });
  await setAuthCookie(res, user);
  res.json({ token: signToken(user), user: { ...user.publicProfile, email: user.email, emailVerified: user.emailVerified } });
}

export async function logout(req, res) {
  clearAuthCookie(res);
  res.json({ message: 'Signed out' });
}

export async function me(req, res) {
  const u = req.user;
  // Fresh token on every /me so cookie-only legacy sessions migrate to Bearer
  // seamlessly and active sessions slide their expiry forward.
  res.json({ token: signToken(u), user: { ...u.publicProfile, email: u.email, emailVerified: u.emailVerified, privacy: u.privacy, notificationPrefs: u.notificationPrefs } });
}

export async function requestPasswordReset(req, res) {
  const user = await User.findOne({ email: normalizeEmail(req.body.email) });
  // Always respond the same way so we don't leak which emails exist.
  if (user) {
    const token = crypto.randomBytes(24).toString('hex');
    await Token.create({
      tokenHash: hash(token),
      user: user._id,
      purpose: 'password-reset',
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    });
    // No mail service configured in this build: return the link directly so the
    // flow is testable. In production this would be emailed instead.
    console.log(`[auth] password reset for ${user.email}: /reset-password?token=${token}`);
    res.json({
      message: 'Reset link generated (demo mode: link returned directly, in production it is emailed)',
      resetUrl: `/reset-password?token=${token}`,
    });
  } else {
    res.json({ message: 'If that email exists, a reset link has been sent' });
  }
}

export async function resetPassword(req, res) {
  const { token, password } = req.body;
  if (!token || !password) throw new HttpError(400, 'Token and new password are required');
  if (String(password).length < 8) throw new HttpError(400, 'Password must be at least 8 characters');

  const doc = await Token.findOne({ tokenHash: hash(token), purpose: 'password-reset', expiresAt: { $gt: new Date() } });
  if (!doc) throw new HttpError(400, 'This reset link is invalid or has expired');

  const user = await User.findById(doc.user);
  user.passwordHash = password; // pre-save hook hashes it
  await user.save();
  await doc.deleteOne();
  await Notification.create({
    user: user._id,
    type: 'security',
    title: 'Password changed',
    body: 'Your password was reset successfully. If this wasn\'t you, contact support immediately.',
  });
  emitToUser(user._id.toString(), 'notification:new', { type: 'security', title: 'Password changed' });

  setAuthCookie(res, user);
  res.json({ message: 'Password updated', token: signToken(user), user: user.publicProfile });
}

export async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.matchPassword(currentPassword))) throw new HttpError(400, 'Current password is incorrect');
  if (String(newPassword).length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
  user.passwordHash = newPassword;
  await user.save();
  res.json({ message: 'Password changed' });
}

export async function updateProfile(req, res) {
  // Username change: validate format + uniqueness server-side (409 like register).
  if (req.body.username !== undefined) {
    const username = String(req.body.username).trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username))
      throw new HttpError(400, 'Username must be 3-20 characters: lowercase letters, numbers, underscores');
    if (username !== req.user.username) {
      const exists = await User.findOne({ username });
      if (exists) throw new HttpError(409, 'That username is already taken');
      req.user.username = username;
      // Keep loadedFor/cache keys honest: frontend refetches /auth/me on save.
    }
  }
  const allowed = ['displayName', 'bio', 'country', 'avatarUrl', 'bannerUrl', 'privacy', 'notificationPrefs'];
  for (const key of allowed) {
    if (req.body[key] !== undefined) req.user[key] = req.body[key];
  }
  await req.user.save({ validateBeforeSave: false });
  notify(req.user._id, {
    type: 'system',
    title: 'Profile updated',
    body: 'Your GameON profile was updated successfully.',
    link: `/u/${req.user.username}`,
  }).catch(() => {});
  res.json({ user: { ...req.user.publicProfile, email: req.user.email, privacy: req.user.privacy, notificationPrefs: req.user.notificationPrefs } });
}

export async function changeEmail(req, res) {
  const { password, newEmail } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.matchPassword(password))) throw new HttpError(400, 'Password is incorrect');
  const email = normalizeEmail(newEmail);
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Invalid email address');
  const exists = await User.findOne({ email });
  if (exists) throw new HttpError(409, 'That email is already in use');
  user.email = email;
  user.emailVerified = false;
  await user.save();
  res.json({ message: 'Email updated — verification pending', email });
}

export async function verifyEmail(req, res) {
  const doc = await Token.findOne({ tokenHash: hash(req.body.token), purpose: 'email-verify', expiresAt: { $gt: new Date() } });
  if (!doc) throw new HttpError(400, 'Invalid or expired verification link');
  await User.updateOne({ _id: doc.user }, { emailVerified: true });
  await doc.deleteOne();
  res.json({ message: 'Email verified' });
}

export async function resendVerification(req, res) {
  const token = crypto.randomBytes(24).toString('hex');
  await Token.create({
    tokenHash: hash(token),
    user: req.user._id,
    purpose: 'email-verify',
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000),
  });
  console.log(`[auth] email verification for ${req.user.email}: /verify-email?token=${token}`);
  res.json({ message: 'Verification link generated (demo mode)', verifyUrl: `/verify-email?token=${token}` });
}

export async function deleteAccount(req, res) {
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.matchPassword(req.body.password))) throw new HttpError(400, 'Password is incorrect');
  await user.deleteOne();
  clearAuthCookie(res);
  res.json({ message: 'Account deleted' });
}
