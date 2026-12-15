import { Router } from 'express';
import { Library } from '../models/library.js';
import { Game } from '../models/game.js';
import { GameActivity } from '../models/gameActivity.js';
import { Favourite } from '../models/favourite.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify } from '../services/realtime.js';

const router = Router();
router.use(requireAuth);

async function getLibrary(userId) {
  return Library.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId, entries: [] } },
    { new: true, upsert: true },
  );
}

router.get('/', async (req, res, next) => {
  try {
    const lib = await getLibrary(req.user._id);
    const ids = lib.entries.map((e) => e.game);
    const games = await Game.find({ _id: { $in: ids } }).lean();
    const gameMap = new Map(games.map((g) => [String(g._id), g]));

    const items = lib.entries
      .map((e) => {
        const g = gameMap.get(String(e.game));
        if (!g) return null;
        return {
          ...g,
          acquiredVia: e.acquiredVia,
          pricePaid: e.pricePaid,
          playtimeMinutes: e.playtimeMinutes,
          lastPlayedAt: e.lastPlayedAt,
          completion: e.completion,
          notes: e.notes,
          favourite: e.favourite,
          addedAt: e.addedAt,
          order: e.order,
        };
      })
      .filter(Boolean);

    res.json({ items });
  } catch (err) { next(err); }
});

// Launch / play tracking. A browser cannot install or execute arbitrary PC
// games — this endpoint records playtime and returns launcher info where the
// game exposes one (e.g. steam:// protocol, official launcher URL).
router.post('/:gameId/launch', async (req, res, next) => {
  try {
    const lib = await getLibrary(req.user._id);
    const entry = lib.entries.find((e) => String(e.game) === String(req.params.gameId));
    if (!entry) throw new HttpError(404, 'This game is not in your library');

    const minutes = Math.max(0, Math.min(Number(req.body.minutes) || 0, 600));
    entry.playtimeMinutes += minutes;
    entry.lastPlayedAt = new Date();
    if (entry.completion === 'unplayed' || entry.completion === 'abandoned') entry.completion = 'playing';
    entry.activity.push({ type: 'played', detail: minutes ? `${minutes} min session` : 'Launched' });
    if (entry.activity.length > 100) entry.activity = entry.activity.slice(-100);
    await lib.save();

    await GameActivity.create({
      user: req.user._id,
      game: entry.game,
      action: minutes ? 'played' : 'launched',
      minutes,
    });

    const game = await Game.findById(entry.game).lean();
    res.json({
      message: 'Session recorded',
      playtimeMinutes: entry.playtimeMinutes,
      completion: entry.completion,
      launcher: game?.launcher || null, // e.g. { type: 'steam', url: 'steam://run/570' }
    });
  } catch (err) { next(err); }
});

// POST /api/library/claim/:gameId — claim a free-to-play game directly.
// Cart/checkout are for paid games only; the backend verifies the game really
// is free so the client can never grant itself paid content.
router.post('/claim/:gameId', async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.gameId).lean();
    if (!game) throw new HttpError(404, 'Game not found');
    if (!game.isFree) throw new HttpError(400, 'This game is not free — add it to the cart to purchase');

    const lib = await getLibrary(req.user._id);
    if (lib.entries.some((e) => String(e.game) === String(game._id)))
      throw new HttpError(409, 'This game is already in your library');

    lib.entries.push({
      game: game._id,
      acquiredVia: 'free',
      pricePaid: 0,
      activity: [{ type: 'added', detail: 'Claimed as free game' }],
    });
    await lib.save();

    await GameActivity.create({ user: req.user._id, game: game._id, action: 'claimed' }).catch(() => {});
    notify(req.user._id, {
      type: 'purchase',
      title: 'Game claimed!',
      body: `${game.title} was added to your library for free.`,
      link: '/library',
    }).catch(() => {});

    res.status(201).json({ message: `${game.title} claimed — added to your library`, slug: game.slug });
  } catch (err) { next(err); }
});

router.put('/:gameId', async (req, res, next) => {
  try {
    const lib = await getLibrary(req.user._id);
    const entry = lib.entries.find((e) => String(e.game) === String(req.params.gameId));
    if (!entry) throw new HttpError(404, 'This game is not in your library');

    const { completion, notes } = req.body;
    if (completion !== undefined) {
      if (!['unplayed', 'playing', 'completed', 'abandoned'].includes(completion))
        throw new HttpError(400, 'Invalid completion status');
      if (completion === 'completed' && entry.completion !== 'completed') {
        await GameActivity.create({ user: req.user._id, game: entry.game, action: 'completed' });
      }
      entry.completion = completion;
      entry.activity.push({ type: 'status', detail: `Marked as ${completion}` });
    }
    if (notes !== undefined) {
      entry.notes = String(notes).slice(0, 2000);
      entry.activity.push({ type: 'note', detail: 'Notes updated' });
    }
    await lib.save();
    res.json({ message: 'Library entry updated', entry: { completion: entry.completion, notes: entry.notes, playtimeMinutes: entry.playtimeMinutes } });
  } catch (err) { next(err); }
});

router.get('/:gameId/activity', async (req, res, next) => {
  try {
    const lib = await getLibrary(req.user._id);
    const entry = lib.entries.find((e) => String(e.game) === String(req.params.gameId));
    if (!entry) throw new HttpError(404, 'This game is not in your library');
    res.json({ activity: entry.activity });
  } catch (err) { next(err); }
});

export default router;
