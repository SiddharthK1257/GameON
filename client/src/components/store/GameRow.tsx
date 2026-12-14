import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../../lib/api';
import { GameCard } from '../layout';
import type { Game } from '../../lib/types';

// Fetches a small curated list of games for a home/store row.
export function GameRow({ title, params, moreTo, accent }: { title: string; params: Record<string, string>; moreTo?: string; accent?: 'green' | 'blue' | 'default' }) {
  const { data, isLoading } = useQuery({
    queryKey: ['games', 'row', title, JSON.stringify(params)],
    queryFn: () => api.get('/games', { params: { limit: 12, ...params } }).then((r) => r.data),
  });
  const ref = useRef<HTMLDivElement>(null);
  const games: Game[] = data?.games || [];

  if (isLoading) return <section className="mx-auto max-w-7xl px-4 mt-10"><div className="h-5 w-40 bg-ink-800 rounded animate-pulse mb-4" /><div className="flex gap-4 overflow-hidden">{[...Array(4)].map((_, i) => <div key={i} className="w-64 shrink-0 h-40 bg-ink-850 rounded-xl animate-pulse" />)}</div></section>;
  if (!games.length) return null;

  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 600, behavior: 'smooth' });
  const titleCls = accent === 'green'
    ? 'font-display text-lg font-bold text-white flex items-center gap-2 before:content-[""] before:w-1.5 before:h-5 before:rounded before:bg-neon-green before:inline-block'
    : accent === 'blue'
      ? 'font-display text-lg font-bold text-white flex items-center gap-2 before:content-[""] before:w-1.5 before:h-5 before:rounded before:bg-neon-blue before:inline-block'
      : 'font-display text-lg font-bold text-white';

  return (
    <section className="mx-auto max-w-7xl px-4 mt-10">
      <div className="flex items-center justify-between mb-3">
        <h2 className={titleCls}>{title}</h2>
        <div className="flex items-center gap-2">
          {moreTo && <Link to={moreTo} className="text-xs text-accent-soft hover:underline">View all</Link>}
          <button onClick={() => scroll(-1)} className="p-1.5 rounded-md bg-ink-800 text-slate-400 hover:text-white" aria-label={`Scroll ${title} left`}><ChevronLeft size={16} /></button>
          <button onClick={() => scroll(1)} className="p-1.5 rounded-md bg-ink-800 text-slate-400 hover:text-white" aria-label={`Scroll ${title} right`}><ChevronRight size={16} /></button>
        </div>
      </div>
      <div ref={ref} className="flex gap-4 overflow-x-auto pb-2 scroll-smooth" style={{ scrollbarWidth: 'none' }}>
        {games.map((g) => (
          <div key={g._id} className="w-64 shrink-0"><GameCard game={g} /></div>
        ))}
      </div>
    </section>
  );
}

// Hero carousel of featured games
export function Hero() {
  const { data } = useQuery({
    queryKey: ['games', 'featured'],
    queryFn: () => api.get('/games', { params: { featured: '1', limit: 5 } }).then((r) => r.data),
  });
  const games: Game[] = data?.games || [];
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (games.length < 2) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % games.length), 7000);
    return () => clearInterval(t);
  }, [games.length]);

  if (!games.length) return null;
  const g = games[idx % games.length];
  const final = g.isFree ? 0 : Math.round(g.price * (1 - g.discountPercent / 100));

  return (
    <div className="relative h-[420px] md:h-[480px] overflow-hidden">
      <img src={g.bannerUrl || g.coverUrl} alt={g.title} className="absolute inset-0 w-full h-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/70 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/40" />
      <div className="relative h-full mx-auto max-w-7xl px-4 flex flex-col justify-end pb-14">
        <span className="chip bg-accent/20 text-accent-soft w-fit mb-3">Featured</span>
        <h1 className="font-display text-4xl md:text-5xl font-bold text-white max-w-2xl">{g.title}</h1>
        <p className="mt-2 text-slate-300 max-w-xl line-clamp-2">{g.shortDescription}</p>
        <div className="mt-4 flex items-center gap-4">
          {g.isFree ? (
            <span className="text-2xl font-bold text-neon-blue">Free</span>
          ) : (
            <div className="flex items-center gap-2">
              {g.discountPercent > 0 && <span className="chip bg-neon-green text-ink-950 font-bold">-{g.discountPercent}%</span>}
              <span className="text-2xl font-bold text-white">{`₹${final.toLocaleString('en-IN')}`}</span>
              {g.discountPercent > 0 && <span className="text-slate-400 line-through">{`₹${g.price.toLocaleString('en-IN')}`}</span>}
            </div>
          )}
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to={`/games/${g.slug}`} className="btn-primary px-6">View Details</Link>
          <Link to="/wishlist" className="btn-secondary">Add to Wishlist</Link>
        </div>
        {games.length > 1 && (
          <div className="absolute right-4 bottom-14 flex gap-2">
            <button onClick={() => setIdx((idx - 1 + games.length) % games.length)} className="p-2 rounded-full glass text-white hover:bg-ink-700"><ChevronLeft size={18} /></button>
            <button onClick={() => setIdx((idx + 1) % games.length)} className="p-2 rounded-full glass text-white hover:bg-ink-700"><ChevronRight size={18} /></button>
          </div>
        )}
        <div className="absolute left-4 bottom-5 flex gap-1.5">
          {games.map((_, i) => (
            <button key={i} onClick={() => setIdx(i)} className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-accent' : 'w-2 bg-ink-600'}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
