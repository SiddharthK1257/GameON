import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Star, ThumbsUp, ThumbsDown, RefreshCw,
  Compass, Check, Heart, Eye,
} from 'lucide-react';
import { api, formatINR, formatDate, getErrorMessage } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../App';
import { Logo } from '../brand/Logo';
import { ChristmasDiscovery } from '../seasonal/ChristmasDiscovery';
import type { DiscoveryGame } from '../types-extra';

// Steam-inspired Discovery Queue: one large card at a time, real signals
// persisted to the backend so nothing repeats within an active queue.
export function useDiscovery(enabled: boolean) {
  return useQuery({
    queryKey: ['discovery'],
    queryFn: () => api.get('/discovery').then((r) => r.data),
    enabled,
  });
}

export function DiscoveryCard({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const reduced = useReducedMotion();
  const [sliding, setSliding] = useState<'next' | 'prev' | null>(null);

  const { data, isLoading, refetch } = useDiscovery(!!user);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['discovery'] });
    qc.invalidateQueries({ queryKey: ['recommendations'] });
  };

  const advance = useMutation({
    mutationFn: async ({ gameId, dir }: { gameId: string; dir?: 'next' | 'prev' }) => {
      setSliding(dir || 'next');
      return api.post('/discovery/next', { gameId }).then((r) => r.data);
    },
    onSettled: () => {
      invalidate();
      setTimeout(() => setSliding(null), 80);
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const feedback = useMutation({
    mutationFn: ({ gameId, interested }: { gameId: string; interested: boolean }) =>
      api.post('/discovery/feedback', { gameId, interested }).then((r) => r.data),
    onSettled: () => {
      toast('Preference saved — the queue adapts', 'success');
      invalidate();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const refresh = useMutation({
    mutationFn: () => api.post('/discovery/refresh'),
    onSettled: () => {
      toast('New queue generated', 'success');
      invalidate();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (!user) {
    return (
      <div className="card p-8 text-center">
        <Compass className="mx-auto text-accent mb-3" size={32} />
        <h3 className="font-display text-lg font-bold text-white">Explore Your Discovery Queue</h3>
        <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
          Sign in and GameON learns what you like — one game at a time.
        </p>
        <Link to="/login" className="btn-primary mt-4">Sign in to start</Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="card p-6 animate-pulse">
        <div className="flex gap-5">
          <div className="w-64 aspect-[16/9] bg-ink-800 rounded-lg shrink-0" />
          <div className="flex-1 space-y-3">
            <div className="h-6 w-2/3 bg-ink-800 rounded" />
            <div className="h-4 w-full bg-ink-800 rounded" />
            <div className="h-4 w-3/4 bg-ink-800 rounded" />
            <div className="h-9 w-40 bg-ink-800 rounded mt-4" />
          </div>
        </div>
      </div>
    );
  }

  const game: DiscoveryGame | null = data?.game;
  const exhausted = data?.exhausted;

  if (exhausted || !game) {
    return (
      <div className="card p-8 text-center">
        <Check className="mx-auto text-neon-green mb-3" size={30} />
        <h3 className="font-display text-lg font-bold text-white">You've reached the end of this queue</h3>
        <p className="text-sm text-slate-500 mt-1">Generate a fresh one — your feedback shapes what comes next.</p>
        <button className="btn-primary mt-4" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          <RefreshCw size={14} className={refresh.isPending ? 'animate-spin' : ''} /> New queue
        </button>
      </div>
    );
  }

  const final = game.isFree ? 0 : Math.round(game.price * (1 - game.discountPercent / 100));
  const discounted = !game.isFree && game.discountPercent > 0;
  const remaining = data?.remaining ?? 0;
  const total = data?.total ?? 0;
  const progress = total ? ((total - remaining) / total) * 100 : 0;

  return (
    <div className="card overflow-hidden relative">
      {/* progress bar + counter */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-ink-700 z-10">
        <div className="h-full bg-gradient-to-r from-accent to-neon-blue transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      <AnimatePresence mode="wait" custom={sliding}>
        <motion.div
          key={game._id}
          initial={reduced ? false : { opacity: 0, x: sliding === 'prev' ? -60 : 60, scale: 0.98 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          exit={reduced ? undefined : { opacity: 0, x: sliding === 'prev' ? 60 : -60, scale: 0.98 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
        >
          <div className={`grid ${compact ? 'sm:grid-cols-[280px_1fr]' : 'md:grid-cols-[420px_1fr]'} gap-0`}>
            {/* artwork with trailer hover */}
            <Link to={`/games/${game.slug}`} className="relative block aspect-video bg-ink-800 group/cover overflow-hidden">
              <img
                src={game.bannerUrl || game.coverUrl}
                alt={game.title}
                className="w-full h-full object-cover transition-transform duration-500 group-hover/cover:scale-[1.04]"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-ink-950/70 via-transparent to-transparent" />
              {discounted && <span className="absolute top-2 left-2 chip bg-neon-green text-ink-950 font-bold">-{game.discountPercent}%</span>}
              {game.isFree && <span className="absolute top-2 left-2 chip bg-neon-blue/20 text-neon-blue font-bold">Free</span>}
            </Link>

            {/* info */}
            <div className="p-5 flex flex-col">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <Link to={`/games/${game.slug}`} className="font-display text-xl font-bold text-white hover:text-accent-soft line-clamp-1">
                    {game.title}
                  </Link>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {game.developer} · {formatDate(game.releaseDate)}
                  </p>
                </div>
                <span className="chip bg-ink-800 text-slate-400 shrink-0">{remaining} left</span>
              </div>

              <p className="mt-2 text-sm text-slate-400 line-clamp-2">{game.shortDescription}</p>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {game.categorySlugs?.slice(0, 3).map((c) => (
                  <Link key={c} to={`/categories/${c}`} className="chip bg-ink-700 text-slate-400 hover:text-white text-[11px]">{c.replace(/-/g, ' ')}</Link>
                ))}
                {game.ratingCount ? (
                  <span className="chip bg-ink-700 text-amber-400 text-[11px]"><Star size={10} className="inline mr-0.5 -mt-0.5" fill="currentColor" />{game.ratingAvg?.toFixed(1)}</span>
                ) : null}
              </div>

              <div className="mt-3 flex items-center gap-2">
                {game.isFree ? (
                  <span className="text-lg font-bold text-neon-blue">Free</span>
                ) : discounted ? (
                  <>
                    <span className="chip bg-neon-green/15 text-neon-green font-bold">-{game.discountPercent}%</span>
                    <span className="text-lg font-bold text-white">{formatINR(final)}</span>
                    <span className="text-sm text-slate-500 line-through">{formatINR(game.price)}</span>
                  </>
                ) : (
                  <span className="text-lg font-bold text-white">{formatINR(final)}</span>
                )}
              </div>

              {/* actions */}
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="btn-secondary text-xs"
                  title="Not interested — fewer like this"
                  onClick={() => feedback.mutate({ gameId: game._id, interested: false })}
                >
                  <ThumbsDown size={13} /> Not Interested
                </button>
                <button
                  className="btn-secondary text-xs"
                  title="Interested — more like this"
                  onClick={() => feedback.mutate({ gameId: game._id, interested: true })}
                >
                  <ThumbsUp size={13} /> Interested
                </button>
                <DlButton game={game} />
                <button
                  className="btn-ghost text-xs"
                  onClick={() => advance.mutate({ gameId: game._id, dir: 'next' })}
                  disabled={advance.isPending}
                >
                  Skip <ChevronRight size={13} />
                </button>
                <button
                  className="btn-ghost text-xs"
                  onClick={() => advance.mutate({ gameId: game._id, dir: 'prev' })}
                  disabled={advance.isPending}
                  title="Show the previous card (does not change your signals)"
                >
                  <ChevronLeft size={13} /> Prev
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* footer controls */}
      <div className="flex items-center gap-3 px-5 py-3 border-t border-ink-800 bg-ink-900/50">
        <div className="flex gap-1 flex-1">
          {Array.from({ length: Math.min(total, 12) }, (_, i) => {
            const done = i < total - remaining;
            return <span key={i} className={`h-1 flex-1 rounded-full max-w-6 ${done ? 'bg-accent' : 'bg-ink-700'}`} />;
          })}
        </div>
        <button className="text-xs text-slate-500 hover:text-slate-300 flex items-center gap-1" onClick={() => refresh.mutate()} disabled={refresh.isPending}>
          <RefreshCw size={11} className={refresh.isPending ? 'animate-spin' : ''} /> Refresh queue
        </button>
      </div>
    </div>
  );
}

// Wishlist toggle used inside the queue card
function DlButton({ game }: { game: DiscoveryGame }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [added, setAdded] = useState(false);
  return (
    <button
      className={`btn text-xs ${added ? 'bg-accent/20 text-accent-soft border border-accent/40' : 'bg-ink-700 text-slate-200 hover:bg-ink-600 border border-ink-600'}`}
      onClick={async () => {
        try {
          await api.post(`/wishlist/${game._id}`);
          setAdded(true);
          toast('Added to wishlist', 'success');
          qc.invalidateQueries({ queryKey: ['wishlist'] });
        } catch (e) {
          toast(getErrorMessage(e), 'error');
        }
      }}
    >
      {added ? <Check size={13} /> : <Heart size={13} />} Wishlist
    </button>
  );
}

// Homepage section wrapper
export function DiscoverySection() {
  const { user } = useAuth();
  const { data } = useDiscovery(!!user);
  const remaining = data?.remaining ?? 0;

  return (
    <section className="mx-auto max-w-7xl px-4 mt-14" id="discovery-queue">
      <div className="flex items-end justify-between mb-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Compass className="text-accent" size={22} /> EXPLORE YOUR DISCOVERY QUEUE
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            {user
              ? remaining > 0
                ? `${remaining} recommendation${remaining === 1 ? '' : 's'} waiting — tell us what looks good`
                : 'Queue complete — refresh for a new batch'
              : 'A personal queue of games picked for you'}
          </p>
        </div>
        <Link to="/discover" className="text-xs text-accent-soft hover:underline shrink-0">Full queue →</Link>
      </div>
      <ChristmasDiscovery />
      <div className="mt-4"><DiscoveryCard /></div>
    </section>
  );
}

export { Eye };
