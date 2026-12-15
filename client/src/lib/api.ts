import axios from 'axios';

export const API_ORIGIN = (
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://gameon-lr4t.onrender.com' : '')
).replace(/\/+$/, '');

export const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  withCredentials: true,
});

// ---- Bearer token storage (primary session mechanism) ----
// The frontend (Vercel) and API (Render) are different sites, so browsers may
// drop/block the cross-site session cookie — that caused "logged in, then
// suddenly logged out" in production. The JWT returned by login/register/me
// is therefore stored here and sent as Authorization: Bearer on every
// request (backend middleware accepts Bearer first, cookie as fallback).
const TOKEN_KEY = 'gameon.token';

export function getToken(): string | null {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function setToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* private mode — cookie fallback still applies */ }
}
export function clearToken(): void { setToken(null); }

// Attach the stored Bearer token to every outgoing request.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token && !config.headers?.Authorization) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Persist tokens returned by auth endpoints; on a protected-endpoint 401 the
// session is genuinely gone (expired/invalid) — clear it centrally instead of
// leaving the UI believing we are logged in while every action fails. Auth
// endpoints themselves are excluded — login failures are normal form errors.
api.interceptors.response.use(
  (r) => {
    const token = (r.data as any)?.token;
    if (typeof token === 'string' && token) setToken(token);
    return r;
  },
  (err) => {
    const url: string = err?.config?.url || '';
    const isAuthCall = /\/auth\/(login|register|me)/.test(url);
    if (err?.response?.status === 401 && !isAuthCall && typeof window !== 'undefined') {
      // Ignore stale 401s from requests sent BEFORE login (no Authorization
      // header attached) that resolve after a fresh token was stored — they
      // must not wipe the brand-new session ("suddenly logged out" race).
      const sentAuth = !!(err?.config?.headers as any)?.Authorization;
      const stalePreLogin = !sentAuth && !!getToken();
      if (!stalePreLogin) {
        clearToken();
        window.dispatchEvent(new CustomEvent('gameon:unauthorized'));
      }
    }
    return Promise.reject(err);
  },
);

export function apiUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${API_ORIGIN}/api${clean}`;
}

export function mediaUrl(src?: string): string {
  if (!src) return '';
  if (src.startsWith('/uploads/')) return `${API_ORIGIN}${src}`;
  return src;
}

export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return (err.response?.data as any)?.message || err.message || 'Something went wrong';
  }
  return err instanceof Error ? err.message : 'Something went wrong';
}

export const formatINR = (n: number | undefined) =>
  `₹${Number(n || 0).toLocaleString('en-IN')}`;

export const formatPlaytime = (minutes: number | undefined) => {
  const m = Number(minutes || 0);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${m % 60}m`;
};

export const formatDate = (d: string | Date | undefined) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const formatDateTime = (d: string | Date | undefined) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit',
      })
    : '—';

export const timeAgo = (d: string | Date | undefined) => {
  if (!d) return '';
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(d);
};
