import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Play, ExternalLink, Star, StickyNote } from 'lucide-react';
import { api, getErrorMessage, formatPlaytime, timeAgo } from '../lib/api';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { Game } from '../lib/types';

const COMPLETIONS = ['unplayed', 'playing', 'completed', 'abandoned'] as const;
type ViewMode = 'grid' | 'list';

export default function LibraryPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState('');
  const [sort, setSort] = useState<'recent' | 'alpha' | 'playtime'>('recent');
  const [view, setView] = useState<ViewMode>('grid');
  const [selected, setSelected] = useState<Game | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['library'],
    queryFn: () => api.get('/library').then((r) => r.data),
  });

  const items: Game[] = data?.items || [];
  const genres = useMemo(
    () => [...new Set(items.flatMap((g) => g.categorySlugs || []))].sort(),
    [items],
  );

  const filtered = useMemo(() => {
    let out = items;
    if (q) out = out.filter((g) => g.title.toLowerCase().includes(q.toLowerCase()));
    if (genre) out = out.filter((g) => g.categorySlugs?.includes(genre));
    if (sort === 'alpha') out = [...out].sort((a, b) => a.title.localeCompare(b.title));
    else if (sort === 'playtime') out = [...out].sort((a, b) => (b.playtimeMinutes || 0) - (a.playtimeMinutes || 0));
    else out = [...out].sort((a, b) => new Date(b.lastPlayedAt || b.addedAt || 0).getTime() - new Date(a.lastPlayedAt || a.addedAt || 0).getTime());
    return out;
  }, [items, q, genre, sort]);

  const recent = [...items].sort((a, b) => new Date(b.lastPlayedAt || 0).getTime() - new Date(a.lastPlayedAt || 0).getTime()).slice(0, 5);
  const totalMinutes = items.reduce((s, g) => s + (g.playtimeMinutes || 0), 0);

  const launch = useMutation({
    mutationFn: (gameId: string) => api.post(`/library/${gameId}/launch`, { minutes: 0 }),
    onSuccess: (res) => {
      toast('Session recorded — play on!', 'success');
      qc.invalidateQueries({ queryKey: ['library'] });
      const launcher = res.data.launcher;
      if (launcher?.url) window.open(launcher.url, '_blank', 'noopener');
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const updateEntry = useMutation({
    mutationFn: ({ gameId, ...body }: { gameId: string; completion?: string; notes?: string }) =>
      api.put(`/library/${gameId}`, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['library'] });
      toast('Library updated', 'success');
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading label="Loading library…" />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;

  if (!items.length)
    return (
      <EmptyState
        title="Your library is empty"
        subtitle="Games you purchase or claim will appear here."
        action={<Link to="/store" className="btn-primary">Browse Store</Link>}
      />
    );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 animate-fadeUp">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">My Library</h1>
          <p className="text-sm text-slate-500">{items.length} games · {formatPlaytime(totalMinutes)} total playtime</p>
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto">
          <div className="relative flex-1 min-w-[10rem] sm:flex-none">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search library…" className="input pl-8 w-full sm:w-48" />
          </div>
          <select value={genre} onChange={(e) => setGenre(e.target.value)} className="input w-[calc(50%-0.25rem)] sm:w-36">
            <option value="">All genres</option>
            {genres.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="input w-[calc(50%-0.25rem)] sm:w-36">
            <option value="recent">Recently played</option>
            <option value="alpha">A–Z</option>
            <option value="playtime">Most played</option>
          </select>
          <div className="flex rounded-lg overflow-hidden border border-ink-600">
            {(['grid', 'list'] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 text-xs ${view === v ? 'bg-accent text-white' : 'bg-ink-800 text-slate-400'}`}>
                {v}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* recently played strip */}
      {recent.some((g) => g.lastPlayedAt) && (
        <section className="mb-8">
          <h2 className="font-display text-base font-bold text-white mb-3">Recently Played</h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {recent.filter((g) => g.lastPlayedAt).map((g) => (
              <button key={g._id} onClick={() => setSelected(g)} className="relative w-56 shrink-0 aspect-[16/9] rounded-xl overflow-hidden group">
                {g.coverUrl && <img src={g.coverUrl} alt={g.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />}
                <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 to-transparent" />
                <div className="absolute bottom-2 left-2 text-left">
                  <p className="text-sm font-semibold text-white truncate max-w-48">{g.title}</p>
                  <p className="text-xs text-slate-400">{formatPlaytime(g.playtimeMinutes)} · {timeAgo(g.lastPlayedAt)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {view === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {filtered.map((g) => (
            <button key={g._id} onClick={() => setSelected(g)} className="card overflow-hidden text-left hover:border-accent/50 transition-all group">
              <div className="aspect-[16/9] bg-ink-800 relative">
                {g.coverUrl && <img src={g.coverUrl} alt={g.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" loading="lazy" />}
                {g.completion === 'completed' && <span className="absolute top-1.5 right-1.5 chip bg-neon-green/20 text-neon-green text-[9px]">100%</span>}
              </div>
              <div className="p-2.5">
                <p className="text-sm font-semibold text-slate-100 truncate">{g.title}</p>
                <p className="text-xs text-slate-500">{formatPlaytime(g.playtimeMinutes)} · {g.completion || 'unplayed'}</p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((g) => (
            <button key={g._id} onClick={() => setSelected(g)} className="card p-3 w-full flex items-center gap-3 text-left hover:border-accent/50">
              <div className="w-24 aspect-[16/9] rounded overflow-hidden bg-ink-800 shrink-0">
                {g.coverUrl && <img src={g.coverUrl} alt={g.title} className="w-full h-full object-cover" loading="lazy" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm">{g.title}</p>
                <p className="text-xs text-slate-500">{formatPlaytime(g.playtimeMinutes)} · {g.completion || 'unplayed'} · added {timeAgo(g.addedAt)}</p>
              </div>
              {g.favourite && <Star size={14} className="text-amber-400 shrink-0" fill="currentColor" />}
            </button>
          ))}
        </div>
      )}

      {/* detail modal */}
      {selected && (
        <div className="fixed inset-0 z-[90] grid place-items-center p-4 bg-ink-950/80 backdrop-blur-sm" onClick={() => setSelected(null)}>
          <div className="card max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex gap-4">
              <div className="w-40 aspect-[16/9] rounded-lg overflow-hidden bg-ink-800 shrink-0">
                {selected.coverUrl && <img src={selected.coverUrl} alt="" className="w-full h-full object-cover" />}
              </div>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-white">{selected.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {formatPlaytime(selected.playtimeMinutes)} played · last played {selected.lastPlayedAt ? timeAgo(selected.lastPlayedAt) : 'never'}
                </p>
                <p className="text-xs text-slate-500">Acquired via {selected.acquiredVia || 'purchase'}</p>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button className="btn-primary flex-1" onClick={() => launch.mutate(selected._id)} disabled={launch.isPending}>
                <Play size={14} /> {launch.isPending ? 'Launching…' : 'Play'}
              </button>
              <Link to={`/games/${selected.slug}`} className="btn-secondary" onClick={() => setSelected(null)}>
                <ExternalLink size={14} /> Store page
              </Link>
            </div>
            <p className="mt-2 text-[11px] text-slate-600">
              GameON records your play sessions. If a game ships with an external launcher (e.g. steam:// protocol), the launch button hands off to it.
            </p>

            <div className="mt-4">
              <label className="label">Completion status</label>
              <select
                value={selected.completion || 'unplayed'}
                onChange={(e) => updateEntry.mutate({ gameId: selected._id, completion: e.target.value })}
                className="input"
              >
                {COMPLETIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="mt-3">
              <label className="label flex items-center gap-1"><StickyNote size={12} /> Personal notes</label>
              <textarea
                rows={3}
                defaultValue={selected.notes || ''}
                onBlur={(e) => {
                  if (e.target.value !== (selected.notes || '')) updateEntry.mutate({ gameId: selected._id, notes: e.target.value });
                }}
                className="input"
                placeholder="Strategies, build ideas, where you left off…"
              />
            </div>
            <ActivityLog gameId={selected._id} />
          </div>
        </div>
      )}
    </div>
  );
}

function ActivityLog({ gameId }: { gameId: string }) {
  const { data } = useQuery({
    queryKey: ['library', gameId, 'activity'],
    queryFn: () => api.get(`/library/${gameId}/activity`).then((r) => r.data),
  });
  const activity = data?.activity || [];
  if (!activity.length) return null;
  return (
    <div className="mt-4">
      <p className="label">Recent activity</p>
      <ul className="text-xs text-slate-500 space-y-1 max-h-28 overflow-y-auto">
        {activity.slice(-8).reverse().map((a: any, i: number) => (
          <li key={i}>• <span className="capitalize text-slate-400">{a.type}</span>{a.detail ? ` — ${a.detail}` : ''}</li>
        ))}
      </ul>
    </div>
  );
}
