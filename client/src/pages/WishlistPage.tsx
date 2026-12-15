import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, ShoppingCart, Star } from 'lucide-react';
import { api, getErrorMessage, formatINR, timeAgo } from '../lib/api';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { Game } from '../lib/types';

export default function WishlistPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['wishlist'],
    queryFn: () => api.get('/wishlist').then((r) => r.data),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['wishlist'] });
    qc.invalidateQueries({ queryKey: ['cart'] });
  };
  const remove = useMutation({
    mutationFn: (gameId: string) => api.delete(`/wishlist/${gameId}`),
    onSuccess: () => { invalidate(); toast('Removed from wishlist', 'info'); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const toCart = useMutation({
    mutationFn: (gameId: string) => api.post(`/wishlist/${gameId}/to-cart`),
    onSuccess: (res) => { invalidate(); toast(res.data.message || 'Moved to cart', 'success'); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const toFav = useMutation({
    mutationFn: (gameId: string) => api.post(`/favourites/${gameId}`),
    onSuccess: () => { toast('Added to favourites', 'success'); qc.invalidateQueries({ queryKey: ['favourites'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading label="Loading wishlist…" />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;
  const items: (Game & { priceAtAdd?: number })[] = data?.items || [];

  if (!items.length)
    return (
      <EmptyState
        title="Your wishlist is empty"
        subtitle="Add games you want to track — we'll notify you on price drops."
        action={<Link to="/store" className="btn-primary">Browse Store</Link>}
      />
    );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-1">Wishlist</h1>
      <p className="text-sm text-slate-500 mb-6">{items.length} games · price-drop alerts on</p>
      <div className="space-y-3">
        {items.map((g) => {
          const final = g.isFree ? 0 : Math.round(g.price * (1 - g.discountPercent / 100));
          const dropped = g.priceAtAdd != null && !g.isFree && final < g.priceAtAdd;
          return (
            <div key={g._id} className="card p-3 flex items-center gap-3">
              <Link to={`/games/${g.slug}`} className="w-24 sm:w-32 aspect-[16/9] rounded-lg overflow-hidden bg-ink-800 shrink-0">
                {g.coverUrl && <img src={g.coverUrl} alt={g.title} className="w-full h-full object-cover" loading="lazy" />}
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={`/games/${g.slug}`} className="font-semibold text-sm text-slate-100 hover:text-accent-soft">{g.title}</Link>
                <p className="text-xs text-slate-500">{g.categorySlugs?.slice(0, 3).join(' · ')}</p>
                <div className="mt-1 flex items-center gap-2">
                  {dropped && <span className="chip bg-neon-green/15 text-neon-green text-[10px]">Price dropped!</span>}
                  {g.discountPercent > 0 && <span className="chip bg-accent/15 text-accent-soft text-[10px]">-{g.discountPercent}%</span>}
                  {g.ratingCount ? <span className="text-xs text-amber-400 flex items-center gap-0.5"><Star size={10} fill="currentColor" />{g.ratingAvg?.toFixed(1)}</span> : null}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-bold text-sm">{g.isFree ? 'Free' : formatINR(final)}</p>
                {dropped && <p className="text-xs text-slate-500 line-through">{formatINR(g.priceAtAdd!)}</p>}
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                {!g.isFree && (
                  <button onClick={() => toCart.mutate(g._id)} className="btn-primary px-2.5 py-1 text-xs" title="Move to cart">
                    <ShoppingCart size={12} /> Cart
                  </button>
                )}
                <div className="flex gap-1">
                  <button onClick={() => toFav.mutate(g._id)} className="btn-ghost p-1.5" title="Add to favourites">
                    <Star size={13} />
                  </button>
                  <button onClick={() => remove.mutate(g._id)} className="btn-ghost p-1.5 text-rose-400" title="Remove">
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
