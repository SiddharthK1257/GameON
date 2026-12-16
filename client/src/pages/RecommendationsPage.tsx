import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Info } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Loading, ErrorState } from '../components/layout';
import { GameCard } from '../components/GameCard';
import type { RecSection } from '../components/types-extra';

export default function RecommendationsPage() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['recommendations', user?.id || 'anon'],
    queryFn: () => api.get('/recommendations?limit=12').then((r) => r.data),
    staleTime: 120_000,
  });

  if (isLoading) return <Loading label="Building your recommendations…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const sections: RecSection[] = data?.sections || [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 animate-fadeUp">
      <div className="flex items-center gap-3 mb-1">
        <span className="p-2 rounded-lg bg-accent/15 text-accent-soft"><Sparkles size={22} /></span>
        <h1 className="font-display text-2xl font-bold text-white">Recommended For You</h1>
      </div>
      <p className="text-sm text-slate-500 mb-2 flex items-center gap-1.5">
        <Info size={13} />
        {data?.personalized
          ? 'Built from your library, wishlist, favourites, reviews and discovery signals.'
          : user
            ? 'Add favourites or wishlist games to unlock personalized picks — showing popular games for now.'
            : 'Sign in to get recommendations built from your own library and taste.'}
      </p>

      {sections.length === 0 && (
        <div className="card p-8 text-center mt-6">
          <p className="text-slate-400 text-sm">Nothing to recommend yet — browse the store or play the discovery queue first.</p>
          <Link to="/discover" className="btn-primary mt-4">Open Discovery Queue</Link>
        </div>
      )}

      {sections.map((s) => (
        <section key={s.title} className="mt-10">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-white">{s.title}</h2>
            <span className="text-xs text-slate-500">{s.reason}</span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {s.games.slice(0, 8).map((g) => (
              <GameCard key={`${s.title}-${g._id}`} game={g as any} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
