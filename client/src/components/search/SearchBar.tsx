import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, TrendingUp, Clock, Gamepad2, User as UserIcon, Users, X } from 'lucide-react';
import { api, formatINR } from '../../lib/api';

interface Results {
  games: { _id: string; slug: string; title: string; coverUrl: string; price: number; discountPercent: number; isFree: boolean }[];
  users: { id?: string; _id?: string; username: string; displayName?: string; avatarUrl?: string }[];
  groups: { _id: string; slug: string; name: string }[];
}

const EMPTY: Results = { games: [], users: [], groups: [] };
const RECENT_KEY = 'gameon.recentSearches';

function loadRecent(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

// Global search with backend suggestions, recent searches, keyboard navigation.
export function SearchBar({ onNavigate }: { onNavigate?: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(-1); // keyboard highlight index
  const [recent, setRecent] = useState<string[]>(loadRecent);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const trimmed = q.trim();

  const { data } = useQuery({
    queryKey: ['search', trimmed],
    queryFn: () => api.get('/search', { params: { q: trimmed } }).then((r) => r.data as Results),
    enabled: open && trimmed.length >= 2,
    staleTime: 20_000,
  });

  const trending = useQuery({
    queryKey: ['search', 'trending-games'],
    queryFn: () => api.get('/games', { params: { trending: '1', limit: 5 } }).then((r) => r.data.games as Results['games']),
    enabled: open && trimmed.length < 2,
    staleTime: 300_000,
  });

  const results: Results = trimmed.length >= 2 ? data || EMPTY : EMPTY;

  // flat list of navigable entries for arrow keys
  const entries: { type: string; label: string; to: string }[] = [
    ...results.games.map((g) => ({ type: 'game', label: g.title, to: `/games/${g.slug}` })),
    ...results.users.map((u) => ({ type: 'user', label: u.username, to: `/u/${u.username}` })),
    ...results.groups.map((g) => ({ type: 'group', label: g.name, to: `/groups/${g.slug}` })),
  ];

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  // "/" focuses search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !(e.target as HTMLElement)?.closest('input, textarea')) {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const remember = (term: string) => {
    const next = [term, ...recent.filter((t) => t !== term)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch { /* private mode */ }
  };

  const go = (to: string, term?: string) => {
    if (term) remember(term);
    setOpen(false);
    setHi(-1);
    setQ('');
    onNavigate?.();
    navigate(to);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed) go(`/store?q=${encodeURIComponent(trimmed)}`, trimmed);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) setOpen(true);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((i) => Math.min(i + 1, entries.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter' && hi >= 0 && entries[hi]) {
      e.preventDefault();
      go(entries[hi].to, trimmed);
    } else if (e.key === 'Escape') {
      setOpen(false);
      setHi(-1);
    }
  };

  return (
    <div ref={boxRef} className="relative flex-1 max-w-md">
      <form onSubmit={submit}>
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => { setQ(e.target.value); setHi(-1); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search games, players, groups…  ( / )"
          className="input pl-9 pr-8 py-1.5"
          aria-label="Search GameON"
          autoComplete="off"
        />
        {q && (
          <button
            type="button"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
            onClick={() => { setQ(''); inputRef.current?.focus(); }}
            aria-label="Clear search"
          >
            <X size={13} />
          </button>
        )}
      </form>

      {open && (
        <div className="absolute top-10 left-0 right-0 card shadow-card p-2 z-50 max-h-[420px] overflow-y-auto">
          {/* no query: recent + trending */}
          {trimmed.length < 2 && (
            <>
              {recent.length > 0 && (
                <div className="mb-2">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1 flex items-center gap-1"><Clock size={10} /> Recent</p>
                  {recent.map((t) => (
                    <button key={t} className="w-full text-left px-2 py-1.5 rounded text-sm text-slate-300 hover:bg-ink-700 flex items-center justify-between" onClick={() => go(`/store?q=${encodeURIComponent(t)}`, t)}>
                      {t}
                      <span
                        className="text-slate-600 hover:text-rose-400"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = recent.filter((x) => x !== t);
                          setRecent(next);
                          try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
                        }}
                      >
                        <X size={12} />
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1 flex items-center gap-1"><TrendingUp size={10} /> Trending</p>
              {(trending.data || []).map((g) => (
                <button key={g._id} className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-ink-700 text-left" onClick={() => go(`/games/${g.slug}`)}>
                  {g.coverUrl ? <img src={g.coverUrl} alt="" className="w-9 h-6 rounded object-cover" loading="lazy" /> : <Gamepad2 size={16} className="text-slate-600" />}
                  <span className="text-sm text-slate-300 flex-1 truncate">{g.title}</span>
                  <span className="text-xs text-slate-500">{g.isFree ? 'Free' : formatINR(g.price)}</span>
                </button>
              ))}
            </>
          )}

          {/* results */}
          {trimmed.length >= 2 && (
            <>
              {results.games.length === 0 && results.users.length === 0 && results.groups.length === 0 && data && (
                <p className="text-sm text-slate-500 text-center py-6">
                  No matches for “{trimmed}” — try a different spelling or browse <button className="text-accent-soft underline" onClick={() => go('/categories')}>categories</button>.
                </p>
              )}
              {!data && <p className="text-sm text-slate-500 text-center py-4">Searching…</p>}
              {results.games.length > 0 && (
                <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1">Games</p>
              )}
              {results.games.map((g, i) => (
                <button
                  key={g._id}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left ${hi === i ? 'bg-ink-700' : 'hover:bg-ink-700'}`}
                  onMouseEnter={() => setHi(i)}
                  onClick={() => go(`/games/${g.slug}`, trimmed)}
                >
                  {g.coverUrl ? <img src={g.coverUrl} alt="" className="w-9 h-6 rounded object-cover" loading="lazy" /> : <Gamepad2 size={16} className="text-slate-600" />}
                  <span className="text-sm text-slate-200 flex-1 truncate">{g.title}</span>
                  <span className="text-xs text-slate-500">{g.isFree ? 'Free' : formatINR(Math.round(g.price * (1 - g.discountPercent / 100)))}</span>
                </button>
              ))}
              {results.users.length > 0 && (
                <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1 mt-1">Players</p>
              )}
              {results.users.map((u, i) => (
                <button
                  key={u._id || u.id}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left ${hi === results.games.length + i ? 'bg-ink-700' : 'hover:bg-ink-700'}`}
                  onMouseEnter={() => setHi(results.games.length + i)}
                  onClick={() => go(`/u/${u.username}`, trimmed)}
                >
                  <UserIcon size={15} className="text-slate-500" />
                  <span className="text-sm text-slate-200 truncate">{u.displayName || u.username} <span className="text-slate-500">@{u.username}</span></span>
                </button>
              ))}
              {results.groups.length > 0 && (
                <p className="text-[10px] uppercase tracking-wider text-slate-500 px-2 py-1 mt-1">Groups</p>
              )}
              {results.groups.map((g, i) => (
                <button
                  key={g._id}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left ${hi === results.games.length + results.users.length + i ? 'bg-ink-700' : 'hover:bg-ink-700'}`}
                  onMouseEnter={() => setHi(results.games.length + results.users.length + i)}
                  onClick={() => go(`/groups/${g.slug}`, trimmed)}
                >
                  <Users size={15} className="text-slate-500" />
                  <span className="text-sm text-slate-200 truncate">{g.name}</span>
                </button>
              ))}
              {results.games.length > 0 && (
                <button className="w-full text-center text-xs text-accent-soft py-2 hover:underline" onClick={() => go(`/store?q=${encodeURIComponent(trimmed)}`, trimmed)}>
                  See all results for “{trimmed}”
                </button>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
