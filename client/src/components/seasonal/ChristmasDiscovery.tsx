import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Star, Snowflake, Gift } from 'lucide-react';
import { api, formatINR } from '../../lib/api';
import { useTheme } from '../../lib/theme';
import type { Game } from '../../lib/types';

/**
 * Christmas discovery marquee: real games from the database (cozy co-op /
 * simulation / story-based, top rated) auto-sliding horizontally with a
 * gentle downward bob. Pauses on hover so cards stay clickable; duplicated
 * list gives a seamless loop. Only in Christmas theme.
 */
export function ChristmasDiscovery() {
  const theme = useTheme((s) => s.theme);
  const { data } = useQuery({
    queryKey: ['games', 'christmas-discovery'],
    queryFn: () => api.get('/games', { params: { cats: 'co-op,simulation,story-based', sort: 'rating', limit: 12 } }).then((r) => r.data),
    enabled: theme === 'christmas',
    staleTime: 120_000,
  });

  if (theme !== 'christmas') return null;
  const games: Game[] = data?.games || [];
  if (!games.length) return null;

  const doubled = [...games, ...games];

  return (
    <section className="mt-2" aria-label="Christmas discovery games">
      <div className="relative overflow-hidden rounded-2xl border border-sky-500/25 seasonal-card">
        <div className="go-xmas-lights h-2.5 w-full" aria-hidden />
        <div className="px-4 sm:px-5 pt-3 pb-1 flex items-center gap-2 flex-wrap">
          <Snowflake size={17} className="text-sky-300" />
          <h3 className="font-display text-base font-bold text-white">Christmas Discovery</h3>
          <span className="chip bg-sky-400/15 text-sky-300 text-[10px] font-semibold">
            <Gift size={10} className="mr-1" /> Cozy picks for the holidays
          </span>
          <span className="ml-auto text-[11px] text-slate-500 hidden sm:block">Hover to pause · click a game to view</span>
        </div>

        <div className="relative py-4 [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
          <div className="go-xmas-track px-2">
            {doubled.map((g, i) => {
              const final = g.isFree ? 0 : Math.round(g.price * (1 - g.discountPercent / 100));
              return (
                <Link
                  key={`${g._id}-${i}`}
                  to={`/games/${g.slug}`}
                  className="go-xmas-card group relative w-56 shrink-0 rounded-xl overflow-hidden border border-ink-600 bg-ink-900 hover:border-sky-400/60 transition-colors"
                  style={{ animationDelay: `${(i % 6) * 0.35}s` }}
                  aria-label={g.title}
                >
                  <div className="aspect-[16/9] bg-ink-800 overflow-hidden">
                    {g.coverUrl && (
                      <img src={g.coverUrl} alt={g.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="text-sm font-semibold text-slate-100 truncate">{g.title}</p>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                      {g.ratingCount ? (
                        <span className="flex items-center gap-0.5 text-amber-400"><Star size={10} fill="currentColor" />{g.ratingAvg?.toFixed(1)}</span>
                      ) : <span>New</span>}
                      <span className="truncate">{g.categorySlugs?.slice(0, 2).join(', ')}</span>
                      <span className={`ml-auto font-semibold ${g.isFree ? 'text-neon-blue' : 'text-slate-200'}`}>
                        {g.isFree ? 'Free' : formatINR(final)}
                      </span>
                    </div>
                  </div>
                  <span aria-hidden className="absolute top-2 left-2 text-sky-200/80"><Snowflake size={13} /></span>
                </Link>
              );
            })}
          </div>
        </div>
        <div className="go-xmas-lights h-2.5 w-full rotate-180" aria-hidden />
      </div>
    </section>
  );
}
