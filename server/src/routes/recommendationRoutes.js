import { Router } from 'express';
import { Game } from '../models/game.js';
import { Library } from '../models/library.js';
import { Wishlist } from '../models/wishlist.js';
import { Favourite } from '../models/favourite.js';
import { DiscoveryState } from '../models/discoveryState.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';

const router = Router();

const CARD_FIELDS =
  'slug title shortDescription coverUrl bannerUrl developer publisher releaseDate categorySlugs tags ' +
  'price discountPercent isFree ratingAvg ratingCount positivePercent';

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function section(title, games, reason) {
  if (!games.length) return null;
  return { title, reason, games };
}

// GET /api/recommendations — personalized sections built from the user's own
// library, wishlist, favourites, ratings and discovery signals.
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const anonymous = !req.user;
    const limit = Math.min(Number(req.query.limit) || 10, 20);

    if (anonymous) {
      // fallback: popular + well-rated — clearly labelled non-personalized
      const [popular, topRated, recent] = await Promise.all([
        Game.find({ available: true }).sort({ ownersCount: -1 }).limit(limit).select(CARD_FIELDS).lean(),
        Game.find({ available: true, ratingCount: { $gte: 2 } }).sort({ ratingAvg: -1 }).limit(limit).select(CARD_FIELDS).lean(),
        Game.find({ available: true }).sort({ releaseDate: -1 }).limit(limit).select(CARD_FIELDS).lean(),
      ]);
      return res.json({
        personalized: false,
        sections: [
          section('Popular on GameON', shuffle(popular), 'Most owned games across the store'),
          section('Highest Rated', topRated, 'What players are rating highly'),
          section('Recently Released', recent, 'The newest additions to the catalogue'),
        ].filter(Boolean),
      });
    }

    const uid = req.user._id;
    const [lib, wl, fav, state] = await Promise.all([
      Library.findOne({ user: uid }).lean(),
      Wishlist.findOne({ user: uid }).lean(),
      Favourite.findOne({ user: uid }).lean(),
      DiscoveryState.findOne({ user: uid }).lean(),
    ]);
    const ownedIds = (lib?.entries || []).map((e) => e.game);
    const wishlistIds = (wl?.items || []).map((i) => i.game);
    const favIds = fav?.games || [];
    const likedIds = state?.interested || [];
    const dismissedIds = state?.notInterested || [];

    const knownIds = [...new Set([...ownedIds, ...wishlistIds, ...favIds, ...likedIds, ...dismissedIds].map(String))];
    const exclude = { _id: { $nin: knownIds } };
    const avail = { available: true };

    // Genre affinities: favourites + liked + owned (weighted) get counted
    const affinity = new Map();
    const bump = (ids, w) =>
      Game.find({ _id: { $in: ids } }).select('categorySlugs tags').lean().then((gs) => {
        for (const g of gs) {
          for (const c of g.categorySlugs || []) affinity.set(c, (affinity.get(c) || 0) + w);
        }
      });
    await Promise.all([
      bump(favIds, 3),
      bump(likedIds, 3),
      bump(ownedIds, 1),
      bump(wishlistIds, 2),
    ]);
    const topGenres = [...affinity.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 8);

    const sections = [];
    const baseSort = { ratingAvg: -1, ratingCount: -1 };

    const tasks = [];

    // 1. Recommended For You — top affinity genres
    if (topGenres.length) {
      tasks.push(
        Game.find({ ...avail, ...exclude, categorySlugs: { $in: topGenres.slice(0, 4) } })
          .sort(baseSort).limit(limit).select(CARD_FIELDS).lean()
          .then((g) => sections.push(section('Recommended For You', shuffle(g), 'Matches your favourite genres'))),
      );
    }

    // 2-3. Because you like <genre> — one per top genre (max 2)
    for (const genre of topGenres.slice(0, 2)) {
      tasks.push(
        Game.find({ ...avail, ...exclude, categorySlugs: genre })
          .sort(baseSort).limit(limit).select(CARD_FIELDS).lean()
          .then((g) => sections.push(section(`Because You Like ${genre.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase())}`, g, `More from ${genre}`))),
      );
    }

    // 4. Similar to your favourites — share ≥2 categories with a favourite
    if (favIds.length) {
      tasks.push(
        Game.find({ _id: { $in: favIds } }).select('categorySlugs').lean().then((favs) => {
          const catSets = favs.map((f) => new Set(f.categorySlugs || []));
          const allCats = [...new Set(catSets.flatMap((s) => [...s]))];
          return Game.find({ ...avail, ...exclude, categorySlugs: { $in: allCats } })
            .sort(baseSort).limit(limit * 2).select(CARD_FIELDS).lean()
            .then((cands) => {
              const scored = cands
                .map((c) => ({ c, overlap: catSets.reduce((n, s) => n + (c.categorySlugs || []).filter((x) => s.has(x)).length, 0) }))
                .filter((x) => x.overlap >= 2)
                .sort((a, b) => b.overlap - a.overlap)
                .slice(0, limit)
                .map((x) => x.c);
              sections.push(section('Similar To Your Favourites', scored, 'Shares genres with games you favourited'));
            });
        }),
      );
    }

    // 5. Based on your wishlist — same genres as wishlisted games
    if (wishlistIds.length) {
      tasks.push(
        Game.find({ _id: { $in: wishlistIds } }).select('categorySlugs').lean().then((wls) => {
          const cats = [...new Set(wls.flatMap((w) => w.categorySlugs || []))];
          if (!cats.length) return;
          return Game.find({ ...avail, ...exclude, categorySlugs: { $in: cats } })
            .sort(baseSort).limit(limit).select(CARD_FIELDS).lean()
            .then((g) => sections.push(section('Based On Your Wishlist', g, 'Games like the ones you\'re waiting for')));
        }),
      );
    }

    // 6. Popular among players like you — popular games you don't own
    tasks.push(
      Game.find({ ...avail, ...exclude }).sort({ ownersCount: -1 }).limit(limit).select(CARD_FIELDS).lean()
        .then((g) => sections.push(section('Popular Among Players Like You', g, 'Most owned across GameON'))),
    );

    // 7. Hidden gems — well rated but few owners
    tasks.push(
      Game.find({ ...avail, ...exclude, ratingAvg: { $gte: 4 }, ratingCount: { $gte: 1 } })
        .sort({ ownersCount: 1, ratingAvg: -1 }).limit(limit).select(CARD_FIELDS).lean()
        .then((g) => sections.push(section('Hidden Gems', g, 'Highly rated, waiting to be discovered'))),
    );

    // 8. Trending
    tasks.push(
      Game.find({ ...avail, ...exclude, trending: true }).sort({ ratingAvg: -1 }).limit(limit).select(CARD_FIELDS).lean()
        .then((g) => sections.push(section('Trending Games', g, 'What the community is playing now'))),
    );

    // 9. Recently released
    tasks.push(
      Game.find({ ...avail, ...exclude }).sort({ releaseDate: -1 }).limit(limit).select(CARD_FIELDS).lean()
        .then((g) => sections.push(section('Recently Released', g, 'New in the catalogue'))),
    );

    // 10. Games you may have missed — older, well-rated, heavily discounted
    tasks.push(
      Game.find({ ...avail, ...exclude, discountPercent: { $gte: 50 } })
        .sort({ discountPercent: -1, ratingAvg: -1 }).limit(limit).select(CARD_FIELDS).lean()
        .then((g) => sections.push(section('Games You May Have Missed', g, 'Deep discounts on great games'))),
    );

    await Promise.all(tasks);

    const withGames = sections.filter(Boolean).filter((s) => s.games.length);
    res.json({ personalized: withGames.length > 0, sections: withGames });
  } catch (err) { next(err); }
});

export default router;
