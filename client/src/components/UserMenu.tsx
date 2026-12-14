import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../lib/auth';
import { api, mediaUrl } from '../lib/api';

export function Avatar({ user, size = 36 }: { user?: { avatarUrl?: string; username: string; displayName?: string } | null; size?: number }) {
  const initial = (user?.displayName || user?.username || '?').charAt(0).toUpperCase();
  return user?.avatarUrl ? (
    <img src={mediaUrl(user.avatarUrl)} alt={user.username} width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <div
      className="rounded-full bg-gradient-to-br from-accent to-neon-blue flex items-center justify-center text-white font-bold select-none"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {initial}
    </div>
  );
}

export function useAuthActions() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  return {
    user,
    logout: async () => {
      await logout();
      qc.clear();
      navigate('/');
    },
    loginRequired: () => !user,
  };
}

export async function requireLogin() {
  try {
    await api.get('/auth/me');
    return true;
  } catch {
    return false;
  }
}

export function UserMenuItems({ onDone }: { onDone: () => void }) {
  const { user, logout } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  if (!user) return null;
  const item = (to: string, label: string) => (
    <button
      className="w-full text-left px-3 py-2 text-sm text-slate-300 hover:bg-ink-700 hover:text-white rounded-md"
      onClick={() => { onDone(); navigate(to); }}
    >
      {label}
    </button>
  );
  return (
    <>
      {item(`/u/${user.username}`, 'Profile')}
      {item('/library', 'Library')}
      {item('/wishlist', 'Wishlist')}
      {item('/orders', 'Orders')}
      {item('/settings', 'Settings')}
      {user.role === 'admin' && item('/admin', 'Admin Dashboard')}
      <hr className="my-1 border-ink-600" />
      <button
        className="w-full text-left px-3 py-2 text-sm text-rose-400 hover:bg-ink-700 rounded-md"
        onClick={async () => { onDone(); await logout(); qc.clear(); navigate('/'); }}
      >
        Sign out
      </button>
    </>
  );
}

export function UserMenuLink({ to, children }: { to: string; children: React.ReactNode }) {
  return <Link className="block px-3 py-2 text-sm text-slate-300 hover:bg-ink-700 hover:text-white rounded-md" to={to}>{children}</Link>;
}
