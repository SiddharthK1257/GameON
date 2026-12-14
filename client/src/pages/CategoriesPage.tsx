import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../lib/api';
import { Loading, ErrorState } from '../components/layout';
import { CategoryArtCard } from '../components/GlobalBackground';

const PAGE_SIZE = 12;

export default function CategoriesPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get('/categories').then((r) => r.data),
  });
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const heroRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  if (isLoading) return <Loading label="Loading categories…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const categories = (data?.categories || []) as any[];

  // Popular genres get the big artwork carousel at the top.
  const spotlight = categories.filter((c) => c.gameCount > 0).slice(0, 6);
  const rest = categories.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(categories.length / PAGE_SIZE));
  const view = params.get('view') === 'all' ? 'all' : 'spotlight';

  const scrollHero = (dir: number) =>
    heroRef.current?.scrollBy({ left: dir * heroRef.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 animate-fadeUp">
      <div className="flex items-end justify-between mb-1">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Categories</h1>
          <p className="text-sm text-slate-500 mt-1">Explore the catalogue by genre</p>
        </div>
        <div className="flex rounded-lg border border-ink-700 overflow-hidden text-xs font-medium">
          <button
            onClick={() => setParams({})}
            className={`px-3 py-1.5 transition-colors ${view === 'spotlight' ? 'bg-accent text-white' : 'bg-ink-850 text-slate-400 hover:text-white'}`}
          >
            Spotlight
          </button>
          <button
            onClick={() => setParams({ view: 'all' })}
            className={`px-3 py-1.5 transition-colors ${view === 'all' ? 'bg-accent text-white' : 'bg-ink-850 text-slate-400 hover:text-white'}`}
          >
            All genres
          </button>
        </div>
      </div>

      {view === 'spotlight' ? (
        <>
          {/* big artwork carousel — Steam "Browse by Category" style */}
          <div className="relative mt-5">
            <div
              ref={heroRef}
              className="flex gap-4 overflow-x-auto pb-2 scroll-smooth"
              style={{ scrollbarWidth: 'none' }}
            >
              {spotlight.map((c) => (
                <SpotlightCard key={c.slug} c={c} />
              ))}
            </div>
            {spotlight.length > 2 && (
              <div className="flex justify-end gap-2 mt-2">
                <button onClick={() => scrollHero(-1)} className="p-2 rounded-md bg-ink-800 text-slate-400 hover:text-white" aria-label="Scroll categories left"><ChevronLeft size={16} /></button>
                <button onClick={() => scrollHero(1)} className="p-2 rounded-md bg-ink-800 text-slate-400 hover:text-white" aria-label="Scroll categories right"><ChevronRight size={16} /></button>
              </div>
            )}
          </div>

          {/* remaining genres in a responsive artwork grid */}
          <h2 className="font-display text-lg font-bold text-white mt-8 mb-3">All genres</h2>
          <div ref={gridRef} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {categories.map((c) => (
              <CategoryArtCard key={c.slug} slug={c.slug} name={c.name} cover={c.cover} gameCount={c.gameCount} to={`/categories/${c.slug}`} />
            ))}
          </div>
        </>
      ) : (
        <>
          {/* paginated full grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-6">
            {rest.map((c) => (
              <CategoryArtCard key={c.slug} slug={c.slug} name={c.name} cover={c.cover} gameCount={c.gameCount} to={`/categories/${c.slug}`} />
            ))}
          </div>
          {pages > 1 && (
            <div className="flex justify-center items-center gap-2 mt-8">
              <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="p-2 rounded-md bg-ink-800 text-slate-400 hover:text-white disabled:opacity-40" aria-label="Previous page"><ChevronLeft size={16} /></button>
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  onClick={() => setPage(n)}
                  className={`w-8 h-8 rounded-md text-xs font-semibold transition-colors ${n === page ? 'bg-accent text-white' : 'bg-ink-800 text-slate-400 hover:text-white'}`}
                >
                  {n}
                </button>
              ))}
              <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages} className="p-2 rounded-md bg-ink-800 text-slate-400 hover:text-white disabled:opacity-40" aria-label="Next page"><ChevronRight size={16} /></button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Big spotlight carousel card. Same graceful fallback behaviour as
 * CategoryArtCard: a gradient base field sits under the artwork, so a
 * loading, missing or failed cover never renders as an empty dark box.
 */
function SpotlightCard({ c }: { c: any }) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const showImage = !!c.cover && !failed;

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    setLoaded(!!(el && el.complete && el.naturalWidth > 0));
  }, [c.cover]);

  return (
    <Link
      to={`/categories/${c.slug}`}
      className="go-cat-card shrink-0 w-[300px] sm:w-[380px] md:w-[440px] aspect-[16/9] group"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-ink-800 via-ink-850 to-ink-900" />
      {showImage && (
        <img
          key={c.cover}
          ref={imgRef}
          src={c.cover}
          alt={`${c.name} games`}
          loading="lazy"
          decoding="async"
          className={loaded ? 'opacity-100' : 'opacity-0'}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
      <div className="go-cat-overlay" />
      <div className="go-cat-name">
        <span className="font-display text-lg">{c.name}</span>
        <span className="block text-xs font-normal text-slate-400">{c.gameCount} games</span>
      </div>
      <span className="absolute top-3 right-3 chip bg-ink-950/70 text-slate-300 text-[11px] backdrop-blur">
        Browse →
      </span>
    </Link>
  );
}
