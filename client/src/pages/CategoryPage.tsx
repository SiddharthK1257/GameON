import { useParams, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import { GameCard } from '../components/GameCard';
import type { Game } from '../lib/types';

export default function CategoryPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['games', 'category', slug],
    queryFn: () => api.get('/games', { params: { category: slug, limit: 60 } }).then((r) => r.data),
  });
  const { data: catData } = useQuery({
    queryKey: ['category', slug],
    queryFn: () => api.get(`/categories/${slug}`).then((r) => r.data),
  });

  if (isLoading) return <Loading label="Loading category…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const games: Game[] = data?.games || [];
  const category = catData?.category;

  return (
    <div className="animate-fadeUp">
      {/* artwork hero for this genre */}
      <div className="relative h-44 md:h-56 overflow-hidden bg-gradient-to-br from-ink-800 via-ink-850 to-ink-900">
        {category?.cover ? (
          <img key={category.cover} src={category.cover} alt="" className="absolute inset-0 w-full h-full object-cover opacity-45"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ink-950/55 to-ink-950" />
        <div className="relative h-full mx-auto max-w-7xl px-4 flex flex-col justify-end pb-5">
          <nav className="text-xs text-slate-400 mb-2">
            <Link to="/categories" className="hover:text-accent-soft">Categories</Link>
            <span className="mx-1.5">/</span>
            <span className="text-slate-200">{category?.name || slug}</span>
          </nav>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-white">{category?.name || slug}</h1>
          <p className="text-sm text-slate-400 mt-1">{games.length} games in this genre</p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 pt-6 pb-10">
        {games.length === 0 ? (
          <EmptyState title="Nothing here yet" subtitle="No games in this category right now." />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {games.map((g) => <GameCard key={g._id} game={g} />)}
          </div>
        )}
      </div>
    </div>
  );
}
