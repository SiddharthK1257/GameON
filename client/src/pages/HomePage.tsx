import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Hero, GameRow } from '../components/store/GameRow';
import { CategoryArtCard } from '../components/GlobalBackground';
import { DiscoverySection } from '../components/discovery/DiscoveryQueue';
import { NewsStrip, NewsletterSection } from '../components/news/NewsStrip';
import { ChristmasBanner } from '../components/seasonal/ChristmasBanner';
import { useTheme } from '../lib/theme';

export default function HomePage() {
  const theme = useTheme((s) => s.theme);
  const christmas = theme === 'christmas';

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => api.get('/categories').then((r) => r.data),
  });
  // the visitor's own view history — powers a genuine "Recently Viewed" row
  const [viewedSlugs, setViewedSlugs] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('gameon.recentlyViewed') || '[]'); } catch { return []; }
  });
  const { data: recentData } = useQuery({
    queryKey: ['games', 'recently-viewed', viewedSlugs.join(',')],
    queryFn: () => api.get('/games', {
      params: viewedSlugs.length ? { slugs: viewedSlugs.join(','), limit: 12 } : { sort: 'popularity', limit: 12 },
    }).then((r) => r.data),
  });
  const categories = catData?.categories || [];

  return (
    <div className="animate-fadeUp">
      <Hero />

      {/* 3. Official GameON News / Announcements */}
      <NewsStrip />

      {/* 4. Trending Games */}
      <GameRow title="Trending Games" params={{ trending: '1' }} moreTo="/store?trending=1" />

      {/* 5. Explore Your Discovery Queue */}
      <DiscoverySection />

      {/* 6. Recommended For You — teaser row; full page has all sections */}
      <RecommendationsTeaser />

      {/* 7. Featured Categories — real genre artwork, Steam-style */}
      <section className="mx-auto max-w-7xl px-4 mt-12">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-white">Featured Categories</h2>
          <Link to="/categories" className="text-xs text-accent-soft hover:underline">All categories</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {categories.slice(0, 8).map((c: any) => (
            <CategoryArtCard
              key={c.slug}
              slug={c.slug}
              name={c.name}
              cover={c.cover}
              gameCount={c.gameCount}
              to={`/categories/${c.slug}`}
            />
          ))}
        </div>
      </section>

      {/* 8. Best Sellers */}
      <GameRow title="Best Sellers" params={{ sort: 'popularity' }} moreTo="/store?sort=popularity" />

      {/* 9. New Releases */}
      <GameRow title="New Releases" params={{ sort: 'newest' }} moreTo="/store?sort=newest" />

      {/* 10. Upcoming Games — future-dated catalogue entries */}
      <GameRow title="Coming Soon" params={{ sort: 'release_asc', releasedAfter: new Date().toISOString().slice(0, 10) }} />

      {/* 11. Popular Free-to-Play Games */}
      <GameRow title="Popular Free-to-Play" params={{ free: '1', sort: 'popularity' }} moreTo="/store?free=1" accent="blue" />

      {/* 12. Christmas Sale / Seasonal Offers */}
      {christmas && <ChristmasBanner />}
      <GameRow
        title={christmas ? 'Christmas Sale — Winter Discounts' : 'Special Offers'}
        params={{ onSale: '1', sort: 'discount' }}
        moreTo="/store?onSale=1"
        accent="green"
      />
      {christmas && (
        <GameRow
          title="Best Games for Christmas"
          params={{ cats: 'co-op,simulation,story-based', sort: 'rating' }}
          moreTo="/store?cats=co-op,simulation,story-based"
        />
      )}

      {/* 13. Recently Viewed / Most Popular */}
      {(recentData?.games?.length || 0) > 0 && (
        <GameRow title="Recently Viewed" params={viewedSlugs.length ? { slugs: viewedSlugs.join(','), limit: '12' } : { sort: 'popularity', limit: '12' }} moreTo="/store" />
      )}

      {/* 14. Community Highlights + 15. Newsletter */}
      <CommunityHighlights />
      <NewsletterSection />
    </div>
  );
}

// "Recommended For You" homepage teaser — pulls the first personalized section.
function RecommendationsTeaser() {
  return (
    <section className="mx-auto max-w-7xl px-4 mt-10">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg font-bold text-white">Recommended For You</h2>
        <Link to="/recommendations" className="text-xs text-accent-soft hover:underline">See all recommendations</Link>
      </div>
      <RecTeaserInner />
    </section>
  );
}

import { useQuery as useQ } from '@tanstack/react-query';
import { Loading } from '../components/layout';
import { GameCard } from '../components/GameCard';
import { useAuth } from '../lib/auth';

function RecTeaserInner() {
  const { user } = useAuth();
  const { data, isLoading } = useQ({
    queryKey: ['recommendations', user?.id || 'anon'],
    queryFn: () => api.get('/recommendations?limit=8').then((r) => r.data),
    staleTime: 120_000,
  });
  if (isLoading) return <Loading />;
  const first = data?.sections?.[0];
  if (!first) return null;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {first.games.slice(0, 4).map((g: any) => (
        <GameCard key={g._id} game={g} />
      ))}
    </div>
  );
}

// Community highlight strip — top recent posts.
function CommunityHighlights() {
  const { data } = useQuery({
    queryKey: ['community', 'highlights'],
    queryFn: () => api.get('/community/posts', { params: { limit: 3, sort: 'popular' } }).then((r) => r.data),
    staleTime: 60_000,
  });
  const posts = data?.posts || [];
  if (!posts.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 mt-14">
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg font-bold text-white">Community Highlights</h2>
        <Link to="/community" className="text-xs text-accent-soft hover:underline">Open community</Link>
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        {posts.map((p: any) => (
          <Link key={p._id} to="/community" className="card p-4 hover:border-accent/50 transition-all">
            <p className="text-sm text-slate-300 line-clamp-3">{p.body}</p>
            <p className="mt-2 text-xs text-slate-500">
              @{p.author?.username} · ♥ {p.likeCount ?? p.likes?.length ?? 0} · {p.commentCount} comments
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}
