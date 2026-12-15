import { Router } from 'express';
import { Game } from '../models/game.js';
import { DiscoveryState } from '../models/discoveryState.js';
import { Library } from '../models/library.js';
import { Wishlist } from '../models/wishlist.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';

const router = Router();

const CARD_FIELDS =
  'slug title shortDescription coverUrl bannerUrl screenshots trailerUrl developer publisher releaseDate ' +
  'categorySlugs tags price discountPercent isFree ratingAvg ratingCount positivePercent platforms';

// Build a fresh queue for a user from real catalogue signals.
async function generateQueue(userId, size = 12) {
  const [state, lib, wl] = await Promise.all([
    DiscoveryState.findOne({ user: userId }),
    Library.findOne({ user: userId }).lean(),
    Wishlist.findOne({ user: userId }).lean(),
  ]);
  const owned = new Set((lib?.entries || []).map((e) => String(e.game)));
  const wishlisted = new Set((wl?.items || []).map((i) => String(i.game)));
  const excluded = new Set([
    ...(state?.interested || []).map(String),
    ...(state?.notInterested || []).map(String),
    ...owned,
  ]);

  // Seeds: genres of games the user actually cares about (library, wishlist,
  // explicit interest). Fall back to popular genres for brand-new accounts.
  const seedGames = await Game.find({ _id: { $in: [...owned, ...wishlisted, ...(state?.interested || [])] } })
    .select('categorySlugs tags')
    .lean();
  const genreCount = new Map();
  for (const g of seedGames) for (const c of g.categorySlugs || []) genreCount.set(c, (genreCount.get(c) || 0) + 1);
  const topGenres = [...genreCount.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 6);

  const baseFilter = { available: true, _id: { $nin: [...excluded] } };
  const sort = { ratingAvg: -1, ratingCount: -1 };

  let candidates = [];
  if (topGenres.length) {
    candidates = await Game.find({ ...baseFilter, categorySlugs: { $in: topGenres } })
      .sort(sort).limit(size * 3).select(CARD_FIELDS).lean();
  }
  if (candidates.length < size) {
    const extra = await Game.find({ ...baseFilter, _id: { $nin: candidates.map((c) => c._id) } })
      .sort(sort).limit(size * 2).select(CARD_FIELDS).lean();
    candidates = [...candidates, ...extra];
  }

  // stable shuffle so the queue feels fresh but stays deterministic per generation
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const queue = candidates.slice(0, size).map((c) => c._id);
  await DiscoveryState.updateOne(
    { user: userId },
    {
      $set: { queue, generatedAt: new Date(), seen: [] },
      $setOnInsert: { user: userId },
    },
    { upsert: true },
  );
  return queue;
}

// GET /api/discovery — current queue head + remaining count
router.get('/', requireAuth, async (req, res, next) => {
  try {
    let state = await DiscoveryState.findOne({ user: req.user._id });
    if (!state || !state.queue?.length) {
      const queue = await generateQueue(req.user._id);
      state = await DiscoveryState.findOne({ user: req.user._id });
      if (!state?.queue?.length) state = { queue, seen: [] };
    }
    const remaining = state.queue.filter((id) => !state.seen.some((s) => String(s) === String(id)));
    if (!remaining.length) return res.json({ game: null, remaining: 0, total: state.queue.length, exhausted: true });

    const game = await Game.findById(remaining[0]).select(CARD_FIELDS).lean();
    if (!game) return res.json({ game: null, remaining: 0, exhausted: true });
    res.json({ game, remaining: remaining.length, total: state.queue.length, exhausted: false });
  } catch (err) { next(err); }
});

function validGameId(id) {
  // MySQL ids are positive integers (as strings at the API boundary).
  return /^\d+$/.test(String(id));
}

// POST /api/discovery/next { gameId } — mark the current card seen, advance
router.post('/next', requireAuth, async (req, res, next) => {
  try {
    const { gameId } = req.body;
    if (!gameId || !validGameId(gameId)) throw new HttpError(400, 'gameId is required');
    const state = await DiscoveryState.findOne({ user: req.user._id });
    if (state) {
      if (!state.seen.some((s) => String(s) === String(gameId))) state.seen.push(gameId);
      state.queue = state.queue.filter((id) => String(id) !== String(gameId));
      await state.save();
    }
    const fresh = await DiscoveryState.findOne({ user: req.user._id });
    const remaining = fresh ? fresh.queue.filter((id) => !fresh.seen.some((s) => String(s) === String(id))) : [];
    if (!remaining.length) return res.json({ game: null, remaining: 0, exhausted: true });
    const game = await Game.findById(remaining[0]).select(CARD_FIELDS).lean();
    res.json({ game, remaining: remaining.length, exhausted: false });
  } catch (err) { next(err); }
});

// POST /api/discovery/feedback { gameId, interested } — persists signals
router.post('/feedback', requireAuth, async (req, res, next) => {
  try {
    const { gameId, interested } = req.body;
    if (!gameId || !validGameId(gameId)) throw new HttpError(400, 'gameId is required');
    const field = interested ? 'interested' : 'notInterested';
    const other = interested ? 'notInterested' : 'interested';
    const state = await DiscoveryState.findOneAndUpdate(
      { user: req.user._id },
      {
        $addToSet: { [field]: gameId },
        $pull: { [other]: gameId },
        $setOnInsert: { user: req.user._id },
      },
      { upsert: true, new: true },
    );
    // a decision consumes the card
    state.queue = (state.queue || []).filter((id) => String(id) !== String(gameId));
    if (!state.seen.some((s) => String(s) === String(gameId))) state.seen.push(gameId);
    await state.save();
    res.json({ message: 'Preference saved' });
  } catch (err) { next(err); }
});

// POST /api/discovery/refresh — build a brand-new queue
router.post('/refresh', requireAuth, async (req, res, next) => {
  try {
    await generateQueue(req.user._id);
    res.json({ message: 'New queue generated' });
  } catch (err) { next(err); }
});

// GET /api/discovery/stats — counts for the queue UI
router.get('/stats', requireAuth, async (req, res, next) => {
  try {
    const state = await DiscoveryState.findOne({ user: req.user._id }).lean();
    res.json({
      interested: state?.interested?.length || 0,
      notInterested: state?.notInterested?.length || 0,
      seenTotal: state?.seen?.length || 0,
    });
  } catch (err) { next(err); }
});

export default router;
