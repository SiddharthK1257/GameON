import { Link, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useReducedMotion } from 'framer-motion';
import { Star, Heart, ShoppingCart, Eye } from 'lucide-react';
import { api, formatINR, getErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { TrailerPlayer } from './media/TrailerPlayer';
import type { Game } from '../lib/types';

interface Props {
  game: Game;
  onWishlist?: (g: Game) => void;
  onFavourite?: (g: Game) => void;
  onQuickView?: (g: Game) => void;
  wishlisted?: boolean;
  favourited?: boolean;
}

/**
 * Store card with lazy hover video preview: after 600ms of hover the trailer
 * (if any) starts muted; leaving the card stops it and restores the cover.
 * Only one card ever mounts a video at a time in practice — the video element
 * is created on first hover and unmounted on leave, so nothing loads eagerly.
 */
export function GameCard({ game, onWishlist, onFavourite, onQuickView, wishlisted, favourited }: Props) {
  const final = game.isFree ? 0 : Math.round(game.price * (1 - game.discountPercent / 100));
  const discounted = !game.isFree && game.discountPercent > 0;
  const reduced = useReducedMotion();
  const navigate = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [hovering, setHovering] = useState(false);
  const [previewOn, setPreviewOn] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canPreview = !!game.trailerUrl && !reduced && !previewFailed;

  const addToCart = async () => {
    if (!user) { navigate('/login'); return; }
    setAdding(true);
    try {
      await api.post(`/cart/${game._id}`, {});
      toast(`${game.title} added to cart`, 'success');
      qc.invalidateQueries({ queryKey: ['cart'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    } finally {
      setAdding(false);
    }
  };

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const enter = () => {
    if (!canPreview || previewOn) return;
    timer.current = setTimeout(() => setPreviewOn(true), 600);
  };
  const leave = () => {
    if (timer.current) clearTimeout(timer.current);
    setPreviewOn(false);
  };

  return (
    <div
      className="card group relative overflow-hidden hover:border-accent/50 hover:shadow-glow transition-all duration-200 animate-fadeUp"
      onMouseEnter={enter}
      onMouseLeave={leave}
    >
      <Link to={`/games/${game.slug}`} className="block aspect-[16/9] overflow-hidden bg-ink-800 relative">
        {previewOn && game.trailerUrl ? (
          <TrailerPlayer
            src={game.trailerUrl}
            poster={game.coverUrl}
            muted
            controls={false}
            className="w-full h-full object-cover"
            onError={() => setPreviewFailed(true)}
          />
        ) : game.coverUrl ? (
          <img
            src={game.coverUrl}
            alt={game.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-4xl font-bold font-display text-ink-600">
            {game.title.slice(0, 2).toUpperCase()}
          </div>
        )}
        {discounted && (
          <span className="absolute top-2 left-2 chip bg-neon-green/15 text-neon-green font-bold">-{game.discountPercent}%</span>
        )}
        {game.isFree && <span className="absolute top-2 left-2 chip bg-neon-blue/15 text-neon-blue font-bold">Free</span>}
      </Link>

      {/* hover action row */}
      <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        {onWishlist && (
          <button
            onClick={(e) => { e.preventDefault(); onWishlist(game); }}
            title="Wishlist"
            className={`p-1.5 rounded-md backdrop-blur ${wishlisted ? 'bg-accent text-white' : 'bg-ink-900/80 text-slate-300 hover:text-white'}`}
          >
            <Star size={14} fill={wishlisted ? 'currentColor' : 'none'} />
          </button>
        )}
        {onFavourite && (
          <button
            onClick={(e) => { e.preventDefault(); onFavourite(game); }}
            title="Favourite"
            className={`p-1.5 rounded-md backdrop-blur ${favourited ? 'bg-neon-pink text-white' : 'bg-ink-900/80 text-slate-300 hover:text-white'}`}
          >
            <Heart size={14} fill={favourited ? 'currentColor' : 'none'} />
          </button>
        )}
        {onQuickView && (
          <button
            onClick={(e) => { e.preventDefault(); onQuickView(game); }}
            title="Quick view"
            className="p-1.5 rounded-md bg-ink-900/80 text-slate-300 hover:text-white backdrop-blur"
          >
            <Eye size={14} />
          </button>
        )}
      </div>

      {/* hover quick actions */}
      <div className="absolute bottom-14 left-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none group-hover:pointer-events-auto">
        <Link
          to={`/games/${game.slug}`}
          className="flex-1 chip bg-ink-900/85 text-slate-200 hover:text-white text-center py-1.5 backdrop-blur"
        >
          View Details
        </Link>
        {!game.isFree && (
          <button
            className="chip bg-accent/90 text-white py-1.5 backdrop-blur disabled:opacity-60"
            title="Add to cart"
            disabled={adding}
            onClick={(e) => { e.preventDefault(); addToCart(); }}
          >
            <ShoppingCart size={12} className="inline -mt-0.5" /> {adding ? '…' : 'Cart'}
          </button>
        )}
      </div>

      <div className="p-3">
        <Link to={`/games/${game.slug}`} className="block font-semibold text-sm text-slate-100 truncate hover:text-accent-soft">
          {game.title}
        </Link>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
          {game.ratingCount ? (
            <span className="flex items-center gap-0.5 text-amber-400">
              <Star size={11} fill="currentColor" /> {game.ratingAvg?.toFixed(1)}
            </span>
          ) : (
            <span>New</span>
          )}
          <span>·</span>
          <span className="truncate">{game.categorySlugs?.slice(0, 2).join(', ')}</span>
        </div>
        <div className="mt-2 flex items-center justify-between">
          {game.isFree ? (
            <span className="text-sm font-semibold text-neon-blue">Free</span>
          ) : discounted ? (
            <span className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-100">{formatINR(final)}</span>
              <span className="text-xs text-slate-500 line-through">{formatINR(game.price)}</span>
            </span>
          ) : (
            <span className="text-sm font-semibold text-slate-100">{formatINR(final)}</span>
          )}
        </div>
      </div>
    </div>
  );
}
