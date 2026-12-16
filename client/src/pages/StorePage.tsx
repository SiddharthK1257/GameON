import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, X } from 'lucide-react';
import { api, formatINR } from '../lib/api';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import { GameCard } from '../components/GameCard';
import type { Game } from '../lib/types';

const SORTS = [
  ['popularity', 'Popularity'],
  ['newest', 'Newest'],
  ['price_asc', 'Price: Low to High'],
  ['price_desc', 'Price: High to Low'],
  ['rating', 'Top Rated'],
  ['discount', 'Biggest Discount'],
  ['title', 'Title A–Z'],
] as const;

export default function StorePage({ discoverMode = false }: { discoverMode?: boolean }) {
  const [sp, setSp] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);

  const { data: metaData } = useQuery({
    queryKey: ['meta', 'filters'],
    queryFn: () => api.get('/games/meta/filters').then((r) => r.data),
  });
  const categories = metaData?.categories || [];
  const priceMax = metaData?.priceRange?.max || 10000;

  const q = sp.get('q') || '';
  const sort = sp.get('sort') || 'popularity';
  const page = Number(sp.get('page')) || 1;
  const selCats = (sp.get('cats') || '').split(',').filter(Boolean);
  const free = sp.get('free') === '1';
  const paid = sp.get('paid') === '1';
  const onSale = sp.get('onSale') === '1';
  const minRating = sp.get('minRating') || '';
  const multiplayer = sp.get('multiplayer') === '1';
  const maxPrice = sp.get('maxPrice') || '';

  const params: Record<string, string> = {};
  if (q) params.q = q;
  params.sort = sort;
  params.page = String(page);
  if (selCats.length) params.cats = selCats.join(',');
  if (free) params.free = '1';
  if (paid) params.paid = '1';
  if (onSale) params.onSale = '1';
  if (minRating) params.minRating = minRating;
  if (multiplayer) params.multiplayer = '1';
  if (maxPrice) params.maxPrice = maxPrice;

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['games', 'browse', params],
    queryFn: () => api.get('/games', { params }).then((r) => r.data),
  });

  const setParam = (key: string, val: string | null, { keepPage = false }: { keepPage?: boolean } = {}) => {
    const next = new URLSearchParams(sp);
    if (val === null || val === '') next.delete(key);
    else next.set(key, val);
    // changing a filter resets to page 1; explicit page changes keep their value
    if (!keepPage && key !== 'page') next.delete('page');
    setSp(next);
  };
  const toggleCat = (slug: string) => {
    const next = selCats.includes(slug) ? selCats.filter((c) => c !== slug) : [...selCats, slug];
    setParam('cats', next.join(',') || null);
  };

  const games: Game[] = data?.games || [];
  const pages = data?.pages || 1;
  const total = data?.total || 0;

  const activeFilters = [
    q && { k: 'q', label: `"${q}"` },
    free && { k: 'free', label: 'Free' },
    paid && { k: 'paid', label: 'Paid' },
    onSale && { k: 'onSale', label: 'On Sale' },
    minRating && { k: 'minRating', label: `${minRating}★+` },
    multiplayer && { k: 'multiplayer', label: 'Multiplayer' },
    maxPrice && { k: 'maxPrice', label: `≤ ${formatINR(Number(maxPrice))}` },
    ...selCats.map((c) => ({ k: `cats:${c}`, label: categories.find((x: any) => x.slug === c)?.name || c })),
  ].filter(Boolean) as { k: string; label: string }[];

  const filterPanel = (
    <aside className={`card p-4 self-start ${showFilters ? 'block' : 'hidden'} lg:block w-full lg:w-60 lg:sticky lg:top-20`}>
      <div className="flex items-center justify-between mb-3">
        <span className="font-semibold text-sm flex items-center gap-1.5"><SlidersHorizontal size={14} /> Filters</span>
        {activeFilters.length > 0 && (
          <button className="text-xs text-accent-soft hover:underline" onClick={() => setSp(new URLSearchParams())}>Clear all</button>
        )}
      </div>

      <p className="label mt-2">Price</p>
      <div className="space-y-1.5 text-sm">
        <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" checked={free} onChange={() => setParam('free', free ? null : '1')} className="accent-violet-500" /> Free to Play</label>
        <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" checked={paid} onChange={() => setParam('paid', paid ? null : '1')} className="accent-violet-500" /> Paid</label>
        <label className="flex items-center gap-2 text-slate-300"><input type="checkbox" checked={onSale} onChange={() => setParam('onSale', onSale ? null : '1')} className="accent-violet-500" /> On Sale</label>
      </div>

      <p className="label mt-4">Max price</p>
      <input
        type="range" min={0} max={priceMax} step={100} value={maxPrice || priceMax}
        onChange={(e) => setParam('maxPrice', e.target.value === String(priceMax) ? null : e.target.value)}
        className="w-full accent-violet-500"
      />
      <p className="text-xs text-slate-500">Up to {formatINR(Number(maxPrice || priceMax))}</p>

      <p className="label mt-4">Rating</p>
      <div className="flex gap-1">
        {['', '3', '4', '4.5'].map((r) => (
          <button key={r || 'any'} onClick={() => setParam('minRating', r || null)}
            className={`px-2 py-1 rounded text-xs ${minRating === r ? 'bg-accent text-white' : 'bg-ink-700 text-slate-400 hover:text-white'}`}>
            {r ? `${r}★+` : 'Any'}
          </button>
        ))}
      </div>

      <p className="label mt-4">Players</p>
      <label className="flex items-center gap-2 text-sm text-slate-300">
        <input type="checkbox" checked={multiplayer} onChange={() => setParam('multiplayer', multiplayer ? null : '1')} className="accent-violet-500" /> Multiplayer
      </label>

      <p className="label mt-4">Categories</p>
      <div className="space-y-1 max-h-60 overflow-y-auto">
        {categories.map((c: any) => (
          <label key={c.slug} className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={selCats.includes(c.slug)} onChange={() => toggleCat(c.slug)} className="accent-violet-500" /> {c.name}
          </label>
        ))}
      </div>
    </aside>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 animate-fadeUp">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">{discoverMode ? 'Discover' : 'Store'}</h1>
          <p className="text-sm text-slate-500">{total} games</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-secondary lg:hidden" onClick={() => setShowFilters((v) => !v)}>
            <SlidersHorizontal size={14} /> Filters
          </button>
          <select value={sort} onChange={(e) => setParam('sort', e.target.value)} className="input w-44">
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>

      {activeFilters.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-4">
          {activeFilters.map((f) => (
            <button key={f.k} onClick={() => setParam(f.k.split(':')[0], f.k.includes(':') ? null : null)} className="chip bg-accent/15 text-accent-soft hover:bg-accent/25">
              {f.label} <X size={10} className="inline ml-0.5" />
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {filterPanel}
        <div className="flex-1">
          {isLoading ? (
            <Loading label="Loading games…" />
          ) : error ? (
            <ErrorState message={(error as any)?.message} onRetry={() => refetch()} />
          ) : games.length === 0 ? (
            <EmptyState title="No games found" subtitle="Try removing some filters or a different search term." />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {games.map((g) => <GameCard key={g._id} game={g} />)}
              </div>
              {pages > 1 && (
                <div className="flex justify-center gap-1.5 mt-8 flex-wrap">
                  <button disabled={page <= 1} onClick={() => { setParam('page', String(page - 1), { keepPage: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="btn-secondary px-3 py-1.5 text-xs">Prev</button>
                  {(() => {
                    // sliding window centred on the current page so page 8+ stays navigable
                    const span = 7;
                    let start = Math.max(1, page - 3);
                    const end = Math.min(pages, start + span - 1);
                    start = Math.max(1, end - span + 1);
                    const out: number[] = [];
                    for (let p = start; p <= end; p++) out.push(p);
                    return out.map((p) => (
                      <button key={p} onClick={() => { setParam('page', String(p), { keepPage: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${p === page ? 'bg-accent text-white' : 'bg-ink-800 text-slate-400 hover:text-white'}`}>
                        {p}
                      </button>
                    ));
                  })()}
                  <button disabled={page >= pages} onClick={() => { setParam('page', String(page + 1), { keepPage: true }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="btn-secondary px-3 py-1.5 text-xs">Next</button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
