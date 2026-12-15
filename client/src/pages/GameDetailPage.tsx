import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Play, Plus, Share2, ThumbsUp, Star, Check, VideoOff } from 'lucide-react';
import { api, formatINR, formatDate, getErrorMessage, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState, Avatar } from '../components/layout';
import { ShareModal } from '../components/ShareModal';
import { TrailerPlayer } from '../components/media/TrailerPlayer';
import { VideoGallery, ScreenshotGallery } from '../components/media/VideoGallery';
import type { Game, Review, Discussion } from '../lib/types';

export default function GameDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [shareOpen, setShareOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'claim' | 'buy' | null>(null);
  const toast = useToast();
  const qc = useQueryClient();
  const [shot, setShot] = useState(0);
  const [tab, setTab] = useState<'about' | 'reviews' | 'discussions' | 'requirements'>('about');
  const [reviewText, setReviewText] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [discTitle, setDiscTitle] = useState('');
  const [discBody, setDiscBody] = useState('');
  const [discCategory, setDiscCategory] = useState('general');
  const [trailerPlaying, setTrailerPlaying] = useState(false);
  const galleryRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['game', slug],
    queryFn: () => api.get(`/games/${slug}`).then((r) => r.data),
  });

  // track the visit so "Recently Viewed" works for signed-out visitors too
  // (signed-in views are also recorded server-side)
  useEffect(() => {
    if (!slug) return;
    try {
      const key = 'gameon.recentlyViewed';
      const cur: string[] = JSON.parse(localStorage.getItem(key) || '[]');
      const next = [slug, ...cur.filter((s) => s !== slug)].slice(0, 12);
      localStorage.setItem(key, JSON.stringify(next));
    } catch { /* private mode — skip */ }
  }, [slug]);

  const game: Game | undefined = data?.game;
  const owned = data?.owned;
  const final = game && !game.isFree ? Math.round(game.price * (1 - game.discountPercent / 100)) : 0;
  const discounted = game && !game.isFree && game.discountPercent > 0;

  const { data: reviewData } = useQuery({
    queryKey: ['game', slug, 'reviews'],
    queryFn: () => api.get(`/games/${slug}/reviews?limit=20`).then((r) => r.data),
    enabled: !!game,
  });
  const { data: discData } = useQuery({
    queryKey: ['game', slug, 'discussions'],
    queryFn: () => api.get(`/games/${slug}/discussions`).then((r) => r.data),
    enabled: !!game,
  });

  if (isLoading) return <Loading label="Loading game…" />;
  if (error || !game) return <ErrorState message={(error as any)?.message} onRetry={() => refetch()} />;

  const media = game.screenshots || [];
  const youTubeTrailer = game.trailerYouTubeId || game.videos?.[0]?.youtubeId || '';
  const canPlayTrailer = !!game.trailerUrl || !!youTubeTrailer;

  const act = async (fn: () => Promise<any>, okMsg?: string) => {
    try {
      const res = await fn();
      if (okMsg) toast(res?.data?.message || okMsg, 'success');
      qc.invalidateQueries({ queryKey: ['game', slug] });
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['wishlist'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  const requireUser = () => {
    if (!user) { navigate('/login', { state: { from: `/games/${slug}` } }); return false; }
    return true;
  };
  const toggleWishlist = () => {
    if (!requireUser()) return;
    act(
      () => (data.wishlisted ? api.delete(`/wishlist/${game._id}`) : api.post(`/wishlist/${game._id}`)),
      data.wishlisted ? 'Removed from wishlist' : 'Added to wishlist',
    );
  };
  const toggleFavourite = () => {
    if (!requireUser()) return;
    act(
      () => (data.favourited ? api.delete(`/favourites/${game._id}`) : api.post(`/favourites/${game._id}`)),
      data.favourited ? 'Removed from favourites' : 'Added to favourites',
    );
  };
  const addToCart = (edition = 'Standard') => {
    if (!requireUser()) return;
    act(() => api.post(`/cart/${game._id}`, { edition }), 'Added to cart');
  };

  const claimFree = async () => {
    if (!user) { navigate('/login', { state: { from: `/games/${slug}` } }); return; }
    setBusyAction('claim');
    try {
      // Backend-verified free claim: POST /api/library/claim/:gameId grants
      // ownership directly (cart/checkout reject free games by design).
      const res = await api.post(`/library/claim/${game._id}`);
      toast(res.data.message || `${game.title} claimed — added to your library`, 'success');
      qc.invalidateQueries({ queryKey: ['game', slug] });
      qc.invalidateQueries({ queryKey: ['library'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    } catch (e: any) {
      if (e?.response?.status === 409) {
        toast('This game is already in your library', 'info');
        qc.invalidateQueries({ queryKey: ['game', slug] });
      } else {
        toast(getErrorMessage(e), 'error');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const buyNow = async () => {
    if (!user) { navigate('/login', { state: { from: `/games/${slug}` } }); return; }
    setBusyAction('buy');
    try {
      await api.post(`/cart/${game._id}`, { edition: 'Standard' });
      toast('Added to cart — taking you to checkout', 'success');
    } catch (e: any) {
      // 409 = already in cart: proceed to checkout anyway with the item present.
      if (e?.response?.status === 409) {
        toast('Already in your cart — taking you to checkout', 'info');
      } else {
        toast(getErrorMessage(e), 'error');
        setBusyAction(null);
        return;
      }
    }
    qc.invalidateQueries({ queryKey: ['cart'] });
    setBusyAction(null);
    navigate('/checkout');
  };

  const submitReview = async () => {
    if (!reviewText.trim()) return toast('Write something first', 'error');
    try {
      if (editingReviewId) {
        await api.put(`/games/${slug}/reviews/${editingReviewId}`, { rating: reviewRating, body: reviewText });
        toast('Review updated', 'success');
      } else {
        await api.post(`/games/${slug}/reviews`, { rating: reviewRating, body: reviewText });
        toast('Review published', 'success');
      }
      setReviewText('');
      setEditingReviewId(null);
      qc.invalidateQueries({ queryKey: ['game', slug, 'reviews'] });
      qc.invalidateQueries({ queryKey: ['game', slug] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  const submitDiscussion = async () => {
    if (!discTitle.trim()) return toast('Add a title', 'error');
    try {
      await api.post(`/games/${slug}/discussions`, { title: discTitle, body: discBody, category: discCategory });
      toast('Discussion created', 'success');
      setDiscTitle('');
      setDiscBody('');
      qc.invalidateQueries({ queryKey: ['game', slug, 'discussions'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  const myReview = (reviewData?.reviews || []).find((r: Review) => user && r.user && (r.user as any).id === user.id);

  return (
    <div className="animate-fadeUp">
      {/* hero */}
      <div className="relative">
        <div className="absolute inset-0 h-80 overflow-hidden">
          {game.bannerUrl || game.coverUrl ? (
            <img src={game.bannerUrl || game.coverUrl} alt="" className="w-full h-full object-cover opacity-30" />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-ink-950/60 to-ink-950" />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 pt-10 pb-6">
          <div className="grid lg:grid-cols-[1fr_380px] gap-8">
            {/* media */}
            <div>
              <div className="aspect-video rounded-xl overflow-hidden bg-ink-800 border border-ink-700">
                {trailerPlaying && game.trailerUrl ? (
                  <TrailerPlayer
                    src={game.trailerUrl}
                    poster={media[0]?.url || game.coverUrl}
                    className="w-full h-full"
                    onEnded={() => setTrailerPlaying(false)}
                    onError={() => setTrailerPlaying(false)}
                  />
                ) : trailerPlaying && !game.trailerUrl && youTubeTrailer ? (
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${youTubeTrailer}?autoplay=1&rel=0&modestbranding=1`}
                    title={`${game.title} trailer`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                    className="w-full h-full bg-black"
                  />
                ) : media[shot] ? (
                  <img src={media[shot].url} alt={game.title} className="w-full h-full object-cover" />
                ) : game.coverUrl ? (
                  <img src={game.coverUrl} alt={game.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full grid place-items-center text-6xl font-display font-bold text-ink-600">{game.title.slice(0, 2).toUpperCase()}</div>
                )}
                {!trailerPlaying && game.trailerUrl && (
                  <button
                    onClick={() => setTrailerPlaying(true)}
                    className="absolute inset-0 grid place-items-center opacity-0 hover:opacity-100 transition-opacity bg-ink-950/50"
                  >
                    <span className="p-4 rounded-full bg-accent text-white shadow-glow"><Play size={28} fill="currentColor" /></span>
                  </button>
                )}
                {!game.trailerUrl && (
                  <div className="absolute top-3 right-3 chip bg-ink-900/85 text-slate-400 text-xs flex items-center gap-1.5">
                    <VideoOff size={13} /> Trailer unavailable for this game
                  </div>
                )}
              </div>
              {media.length > 1 && (
                <div ref={galleryRef} className="mt-2 flex gap-2 overflow-x-auto pb-1">
                  {media.map((s: any, i: number) => (
                    <button
                      key={i}
                      onClick={() => { setShot(i); setTrailerPlaying(false); }}
                      className={`shrink-0 w-28 aspect-video rounded-md overflow-hidden border-2 ${i === shot && !trailerPlaying ? 'border-accent' : 'border-transparent opacity-60 hover:opacity-100'}`}
                    >
                      <img src={s.url} alt="" className="w-full h-full object-cover" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* purchase panel */}
            <div className="card p-5 self-start">
              <h1 className="font-display text-2xl font-bold text-white">{game.title}</h1>
              <p className="mt-1 text-sm text-slate-400">{game.shortDescription}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {game.categorySlugs?.map((c) => (
                  <Link key={c} to={`/categories/${c}`} className="chip bg-ink-700 text-slate-300 hover:bg-ink-600">{c}</Link>
                ))}
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm">
                {game.ratingCount ? (
                  <span className="flex items-center gap-1 text-amber-400 font-semibold">
                    <Star size={14} fill="currentColor" /> {game.ratingAvg?.toFixed(1)}
                    <span className="text-slate-500 font-normal">({game.ratingCount})</span>
                  </span>
                ) : (
                  <span className="text-slate-500">No reviews yet</span>
                )}
                {game.positivePercent != null && (
                  <span className="text-neon-green">{game.positivePercent}% positive</span>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-ink-700">
                {owned ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-neon-green text-sm font-semibold">
                      <Check size={16} /> In your library
                    </div>
                    <Link to="/library" className="btn-primary w-full">Open in Library</Link>
                  </div>
                ) : game.isFree ? (
                  <div className="space-y-3">
                    <span className="text-lg font-bold text-neon-blue">Free to Play</span>
                    <button className="btn-primary w-full" onClick={claimFree} disabled={busyAction === 'claim'}>
                      {busyAction === 'claim' ? 'Claiming…' : 'Claim Now'}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {discounted && (
                      <div className="flex items-center gap-2">
                        <span className="chip bg-neon-green/15 text-neon-green font-bold">-{game.discountPercent}%</span>
                        <span className="text-sm text-slate-500 line-through">{formatINR(game.price)}</span>
                      </div>
                    )}
                    <div className="text-2xl font-bold text-white">{formatINR(final)}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button className="btn-primary" onClick={() => addToCart()} disabled={busyAction !== null}>Add to Cart</button>
                      <button className="btn-secondary" onClick={buyNow} disabled={busyAction !== null}>
                        {busyAction === 'buy' ? 'Please wait…' : 'Buy Now'}
                      </button>
                    </div>
                  </div>
                )}
                {/* editions */}
                {(game.editions?.length ?? 0) > 1 && (
                  <div className="mt-4">
                    <p className="label">Editions</p>
                    <div className="space-y-1.5">
                      {game.editions!.map((e) => (
                        <button
                          key={e.name}
                          onClick={() => addToCart(e.name)}
                          disabled={owned}
                          className="w-full flex items-center justify-between rounded-lg border border-ink-600 px-3 py-2 text-left text-sm hover:border-accent/60 disabled:opacity-40"
                        >
                          <span>
                            <span className="font-semibold text-slate-200">{e.name}</span>
                            <span className="block text-xs text-slate-500">{e.perks.join(' · ')}</span>
                          </span>
                          <span className="font-semibold text-slate-100">{formatINR(Math.round(e.price * (1 - e.discountPercent / 100)))}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <button className="btn-ghost text-xs" onClick={toggleWishlist}>{data.wishlisted ? '★ Wishlisted' : '☆ Wishlist'}</button>
                  <button className="btn-ghost text-xs" onClick={toggleFavourite}>{data.favourited ? '♥ Favourited' : '♡ Favourite'}</button>
                  <button
                    className="btn-ghost text-xs"
                    onClick={() => setShareOpen(true)}
                  >
                    <Share2 size={13} /> Share
                  </button>
                </div>
                <dl className="mt-5 text-xs space-y-1.5 text-slate-500">
                  <div className="flex justify-between"><dt>Developer</dt><dd className="text-slate-300">{game.developer}</dd></div>
                  <div className="flex justify-between"><dt>Publisher</dt><dd className="text-slate-300">{game.publisher}</dd></div>
                  <div className="flex justify-between"><dt>Release</dt><dd className="text-slate-300">{formatDate(game.releaseDate)}</dd></div>
                  <div className="flex justify-between"><dt>Platforms</dt><dd className="text-slate-300">{game.platforms?.join(', ')}</dd></div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} title={game.title} url={window.location.href} text={`Check out "${game.title}" on GameON`} />

      {/* tabs */}
      <div className="mx-auto max-w-7xl px-4">
        <div className="flex gap-1 border-b border-ink-700 mb-6 overflow-x-auto">
          {(['about', 'reviews', 'discussions', 'requirements'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-2.5 text-sm font-medium capitalize whitespace-nowrap border-b-2 -mb-px transition-colors ${
                tab === t ? 'border-accent text-white' : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {t === 'requirements' ? 'System Requirements' : t}
            </button>
          ))}
        </div>

        {tab === 'about' && (
          <div className="grid lg:grid-cols-[1fr_320px] gap-8 pb-12">
            <div className="min-w-0">
              <div className="prose prose-invert max-w-none">
                <p className="text-slate-300 leading-relaxed whitespace-pre-line">{game.description || game.shortDescription}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {game.tags?.map((t) => <span key={t} className="chip bg-ink-700 text-slate-400">{t}</span>)}
                </div>
              </div>
              {/* official publisher trailers & gameplay videos */}
              <VideoGallery videos={game.videos || []} poster={game.bannerUrl || game.coverUrl} />
              {/* screenshot gallery with lightbox */}
              <ScreenshotGallery shots={media} title={game.title} />
            </div>
            <div>
              <h3 className="font-semibold text-white mb-3">Related Games</h3>
              <div className="space-y-2">
                {(data.related || []).map((r: Game) => (
                  <Link key={r.slug} to={`/games/${r.slug}`} className="flex items-center gap-3 card p-2 hover:border-accent/50">
                    <div className="w-20 aspect-[16/9] rounded overflow-hidden bg-ink-800 shrink-0">
                      {r.coverUrl && <img src={r.coverUrl} alt={r.title} className="w-full h-full object-cover" loading="lazy" />}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-200 truncate">{r.title}</p>
                      <p className="text-xs text-slate-500">
                        {r.isFree ? 'Free' : formatINR(Math.round(r.price * (1 - r.discountPercent / 100)))}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'reviews' && (
          <div className="grid lg:grid-cols-[1fr_320px] gap-8 pb-12">
            <div className="space-y-4">
              {user && !myReview && (
                <div className="card p-4">
                  <p className="font-semibold text-sm mb-2">Write a review</p>
                  <div className="flex gap-1 mb-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} onClick={() => setReviewRating(n)}>
                        <Star size={20} className={n <= reviewRating ? 'text-amber-400' : 'text-ink-600'} fill={n <= reviewRating ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                  </div>
                  <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={3} className="input" placeholder="Share your experience…" />
                  <button className="btn-primary mt-2" onClick={submitReview}>Publish Review</button>
                </div>
              )}
              {(reviewData?.reviews || []).length === 0 && <EmptyState title="No reviews yet" subtitle="Be the first to review this game." />}
              {(reviewData?.reviews || []).map((r: Review) => (
                <ReviewCard key={r._id} review={r} slug={slug!} mine={myReview && r._id === myReview._id}
                  onEdit={() => { setEditingReviewId(r._id); setReviewRating(r.rating); setReviewText(r.body); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
              ))}
            </div>
            <div className="card p-4 self-start">
              <p className="text-3xl font-bold text-white">{game.ratingAvg?.toFixed(1) || '—'} <span className="text-base text-slate-500">/ 5</span></p>
              <p className="text-xs text-slate-500">{game.ratingCount || 0} reviews</p>
              {game.positivePercent != null && (
                <>
                  <div className="mt-3 h-2 rounded-full bg-ink-700 overflow-hidden">
                    <div className="h-full bg-neon-green" style={{ width: `${game.positivePercent}%` }} />
                  </div>
                  <p className="mt-1 text-xs text-neon-green">{game.positivePercent}% positive</p>
                </>
              )}
            </div>
          </div>
        )}

        {tab === 'discussions' && (
          <div className="grid lg:grid-cols-[1fr_320px] gap-8 pb-12">
            <div className="space-y-3">
              {user && (
                <div className="card p-4">
                  <p className="font-semibold text-sm mb-2">Start a discussion</p>
                  <div className="flex gap-2 mb-2">
                    <select value={discCategory} onChange={(e) => setDiscCategory(e.target.value)} className="input w-36">
                      <option value="general">General</option>
                      <option value="question">Question</option>
                      <option value="tips">Tips</option>
                      <option value="bug">Bug report</option>
                    </select>
                    <input value={discTitle} onChange={(e) => setDiscTitle(e.target.value)} placeholder="Title" className="input flex-1" />
                  </div>
                  <textarea value={discBody} onChange={(e) => setDiscBody(e.target.value)} rows={2} className="input" placeholder="Details…" />
                  <button className="btn-primary mt-2" onClick={submitDiscussion}>Post Discussion</button>
                </div>
              )}
              {(discData?.discussions || []).length === 0 && <EmptyState title="No discussions yet" subtitle="Start the first thread for this game." />}
              {(discData?.discussions || []).map((d: Discussion) => (
                <Link key={d._id} to={`/discussions/${d._id}`} className="block card p-4 hover:border-accent/50">
                  <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                    <span className="chip bg-ink-700">{d.category}</span>
                    <span>{d.author?.username}</span>
                    <span>· {timeAgo(d.createdAt)}</span>
                  </div>
                  <p className="font-semibold text-slate-100">{d.title}</p>
                  <p className="text-sm text-slate-500 line-clamp-1">{d.body}</p>
                  <p className="mt-1 text-xs text-slate-500 flex items-center gap-1"><ThumbsUp size={11} /> {d.upvotes?.length || 0} · {d.replyCount} replies</p>
                </Link>
              ))}
            </div>
            <div />
          </div>
        )}

        {tab === 'requirements' && (
          <div className="pb-12">
            <div className="grid md:grid-cols-2 gap-4 max-w-3xl">
              <div className="card p-5">
                <h3 className="font-semibold text-white mb-3">Minimum</h3>
                <SysReqList req={game.sysRequirements?.min} />
              </div>
              <div className="card p-5">
                <h3 className="font-semibold text-white mb-3">Recommended</h3>
                <SysReqList req={game.sysRequirements?.rec} />
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-600">
              {game.sysRequirements
                ? 'Requirements sourced from the publisher\'s official PC specifications.'
                : 'Generic requirements shown for demo catalogue entries; publisher pages list exact specs.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function SysReqList({ req }: { req?: { os?: string; processor?: string; memory?: string; graphics?: string; storage?: string } }) {
  const rows: [string, string | undefined][] = req
    ? [['OS', req.os], ['Processor', req.processor], ['Memory', req.memory], ['Graphics', req.graphics], ['Storage', req.storage]]
    : [['OS', 'Windows 10 64-bit'], ['Processor', 'Quad-core 2.5 GHz'], ['Memory', '8 GB'], ['Graphics', 'DirectX 11 compatible, 2 GB VRAM'], ['Storage', '30 GB available']];
  return (
    <ul className="text-sm text-slate-400 space-y-1.5">
      {rows.map(([k, v]) => <li key={k}><span className="text-slate-500">{k}:</span> {v}</li>)}
    </ul>
  );
}

function ReviewCard({ review, slug, mine, onEdit }: { review: Review; slug: string; mine?: boolean; onEdit: () => void }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const helpful = user && review.helpfulBy?.includes(user.id);

  const markHelpful = async () => {
    try {
      await api.post(`/games/${slug}/reviews/${review._id}/helpful`);
      qc.invalidateQueries({ queryKey: ['game', slug, 'reviews'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  return (
    <div className="card p-4">
      <div className="flex items-center gap-3">
        <Avatar user={review.user} size={36} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-slate-200">
            {review.user?.displayName || review.user?.username}
            {review.verifiedOwner && <span className="ml-2 chip bg-neon-blue/10 text-neon-blue text-[10px]">Verified Owner</span>}
          </p>
          <p className="text-xs text-slate-500">{timeAgo(review.createdAt)}</p>
        </div>
        <div className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star key={n} size={13} className={n <= review.rating ? 'text-amber-400' : 'text-ink-600'} fill={n <= review.rating ? 'currentColor' : 'none'} />
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-300 whitespace-pre-line">{review.body}</p>
      <div className="mt-2 flex gap-3 text-xs">
        <button onClick={markHelpful} className={`flex items-center gap-1 ${helpful ? 'text-accent-soft' : 'text-slate-500 hover:text-slate-300'}`}>
          <ThumbsUp size={12} /> Helpful ({review.helpfulCount || 0})
        </button>
        {mine && (
          <>
            <button onClick={onEdit} className="text-slate-500 hover:text-slate-300">Edit</button>
            <button
              onClick={async () => {
                try {
                  await api.delete(`/games/${slug}/reviews/${review._id}`);
                  qc.invalidateQueries({ queryKey: ['game', slug, 'reviews'] });
                  qc.invalidateQueries({ queryKey: ['game', slug] });
                } catch (e) { toast(getErrorMessage(e), 'error'); }
              }}
              className="text-rose-400 hover:text-rose-300"
            >
              Delete
            </button>
          </>
        )}
      </div>
    </div>
  );
}
