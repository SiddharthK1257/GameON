import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Heart, ShoppingCart, Menu, X, Sun, Snowflake } from 'lucide-react';
import { useAuth } from '../../lib/auth';
import { useTheme } from '../../lib/theme';
import { api } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { Avatar, UserMenuItems } from './index';
import { Logo } from '../brand/Logo';
import { SearchBar } from '../search/SearchBar';

const NAV = [
  { to: '/', label: 'Home' },
  { to: '/store', label: 'Store' },
  { to: '/discover', label: 'Discover' },
  { to: '/recommendations', label: 'For You' },
  { to: '/categories', label: 'Categories' },
  { to: '/news', label: 'News' },
  { to: '/downloads', label: 'Downloads' },
  { to: '/community', label: 'Community' },
  { to: '/library', label: 'Library' },
];

export function Navbar() {
  const { user, loading } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { theme, setTheme, snowEnabled, setSnow } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const { data: cartData } = useQuery({
    queryKey: ['cart'],
    queryFn: () => api.get('/cart').then((r) => r.data),
    enabled: !!user,
    refetchOnWindowFocus: false,
  });
  const { data: notifData } = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api.get('/notifications/unread-count').then((r) => r.data),
    enabled: !!user,
  });

  // realtime notification badge
  useEffect(() => {
    if (!user) return;
    const s = getSocket();
    const onNew = () => qc.invalidateQueries({ queryKey: ['notifications'] });
    const onPaid = () => qc.invalidateQueries({ queryKey: ['cart'] });
    s.on('notification:new', onNew);
    s.on('order:paid', onPaid);
    return () => {
      s.off('notification:new', onNew);
      s.off('order:paid', onPaid);
    };
  }, [user, qc]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = notifData?.unreadCount || 0;
  const cartCount = cartData?.count || 0;
  const christmas = theme === 'christmas';

  const toggleTheme = () => {
    if (christmas) {
      setTheme('default');
    } else {
      setTheme('christmas');
      if (!snowEnabled) setSnow(true);
    }
  };

  return (
    <header className="sticky top-0 z-50 glass border-b border-ink-700">
      <div className="mx-auto max-w-7xl px-4 h-16 flex items-center gap-3">
        <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="GameON home">
          <Logo size={30} />
        </Link>

        <nav className="hidden xl:flex items-center gap-0.5">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${isActive ? 'text-white bg-ink-700' : 'text-slate-400 hover:text-white hover:bg-ink-800'}`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden md:flex flex-1 justify-center px-2">
          <SearchBar />
        </div>

        <div className="flex items-center gap-1 ml-auto md:ml-0" ref={menuRef}>
          {/* seasonal theme toggle */}
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-lg transition-colors ${christmas ? 'text-sky-300 bg-sky-500/10' : 'text-slate-300 hover:text-white hover:bg-ink-700'}`}
            title={christmas ? 'Switch to default dark theme' : 'Switch to Christmas theme'}
            aria-label={christmas ? 'Switch to default theme' : 'Enable Christmas theme'}
          >
            {christmas ? <Snowflake size={19} className="animate-none" /> : <Sun size={19} />}
          </button>
          {/* cart */}
          <Link to="/cart" className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-ink-700" title="Cart">
            <ShoppingCart size={20} />
            {cartCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 bg-accent text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                {cartCount}
              </span>
            )}
          </Link>
          {/* wishlist */}
          <Link to="/wishlist" className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-ink-700 hidden sm:block" title="Wishlist">
            <Heart size={20} />
          </Link>
          {/* notifications */}
          {user && (
            <div className="relative">
              <button
                onClick={() => { setNotifOpen((v) => !v); setUserMenuOpen(false); }}
                className="relative p-2 rounded-lg text-slate-300 hover:text-white hover:bg-ink-700"
                title="Notifications"
              >
                <Bell size={20} />
                {unread > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-rose-500 text-white text-[10px] font-bold rounded-full min-w-[16px] h-4 flex items-center justify-center px-1">
                    {unread > 99 ? '99+' : unread}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-12 w-[min(20rem,calc(100vw-2rem))] card shadow-card p-2 max-h-96 overflow-y-auto">
                  <div className="flex items-center justify-between px-2 py-1">
                    <span className="text-sm font-semibold">Notifications</span>
                    <button className="text-xs text-accent-soft hover:underline" onClick={() => { setNotifOpen(false); navigate('/notifications'); }}>
                      View all
                    </button>
                  </div>
                  <MiniNotifications onOpen={() => setNotifOpen(false)} />
                </div>
              )}
            </div>
          )}
          {/* user */}
          {!loading && user && (
            <div className="relative">
              <button
                onClick={() => { setUserMenuOpen((v) => !v); setNotifOpen(false); }}
                className="flex items-center gap-2 p-1 rounded-full hover:bg-ink-700"
              >
                <Avatar user={user} size={32} />
              </button>
              {userMenuOpen && (
                <div className="absolute right-0 top-12 w-52 card shadow-card p-1.5">
                  <div className="px-3 py-2">
                    <p className="text-sm font-semibold text-white truncate">{user.displayName || user.username}</p>
                    <p className="text-xs text-slate-500">@{user.username}</p>
                  </div>
                  <UserMenuItems onDone={() => setUserMenuOpen(false)} />
                </div>
              )}
            </div>
          )}
          {!loading && !user && (
            <div className="flex items-center gap-2">
              <Link to="/login" className="btn-ghost hidden sm:inline-flex">Sign in</Link>
              <Link to="/register" className="btn-primary hidden sm:inline-flex">Sign up</Link>
            </div>
          )}
          {/* mobile menu toggle */}
          <button className="xl:hidden p-2 text-slate-300" onClick={() => setMobileOpen((v) => !v)} aria-label="Menu">
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="xl:hidden border-t border-ink-700 bg-ink-900 px-4 py-3 space-y-1 max-h-[70vh] overflow-y-auto">
          <div className="md:hidden mb-2">
            <SearchBar onNavigate={() => setMobileOpen(false)} />
          </div>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) => `block px-3 py-2.5 rounded-lg text-sm font-medium ${isActive ? 'text-white bg-ink-700' : 'text-slate-400'}`}
            >
              {n.label}
            </NavLink>
          ))}
          <button
            onClick={() => { toggleTheme(); setMobileOpen(false); }}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-400 hover:text-white"
          >
            {christmas ? <><Snowflake size={14} className="inline mr-2" />Christmas theme: on</> : <><Sun size={14} className="inline mr-2" />Christmas theme: off</>}
          </button>
          {!user && (
            <div className="flex gap-2 pt-2">
              <Link to="/login" className="btn-secondary flex-1" onClick={() => setMobileOpen(false)}>Sign in</Link>
              <Link to="/register" className="btn-primary flex-1" onClick={() => setMobileOpen(false)}>Sign up</Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

function MiniNotifications({ onOpen }: { onOpen: () => void }) {
  const { data } = useQuery({
    queryKey: ['notifications', 'list', 1],
    queryFn: () => api.get('/notifications?limit=6').then((r) => r.data),
  });
  const list = data?.notifications || [];
  if (!list.length) return <p className="text-xs text-slate-500 text-center py-6">No notifications yet</p>;
  return (
    <div className="space-y-1">
      {list.map((n: any) => (
        <Link
          key={n._id}
          to={n.link || '/notifications'}
          onClick={onOpen}
          className={`block px-2 py-2 rounded-lg hover:bg-ink-700 ${!n.read ? 'bg-accent/10' : ''}`}
        >
          <p className={`text-xs font-medium ${!n.read ? 'text-white' : 'text-slate-300'}`}>{n.title}</p>
          <p className="text-xs text-slate-500 line-clamp-1">{n.body}</p>
        </Link>
      ))}
    </div>
  );
}
