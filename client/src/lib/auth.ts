import { create } from 'zustand';
import { api, clearToken } from './api';
import { disconnectSocket } from './socket';
import type { User } from './types';

interface AuthState {
  user: User | null;
  loading: boolean;
  fetchUser: () => Promise<void>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  loading: true,
  fetchUser: async () => {
    try {
      // Stored Bearer token (if any) is attached by the api interceptor;
      // cookie-only legacy sessions still work and migrate: the /me response
      // now carries a token, which the response interceptor persists.
      const { data } = await api.get('/auth/me');
      set({ user: data.user, loading: false });
    } catch {
      clearToken();
      set({ user: null, loading: false });
    }
  },
  setUser: (u) => set({ user: u, loading: false }),
  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch { /* server cookie clear is best-effort; local session ends below */ } finally {
      clearToken();
      disconnectSocket();
      set({ user: null });
    }
  },
}));

// Clear stale user state when any protected request comes back 401 (expired
// session). Registered once after the store exists.
if (typeof window !== 'undefined') {
  window.addEventListener('gameon:unauthorized', () => {
    const s = useAuth.getState();
    if (s.user) s.setUser(null);
  });
}
