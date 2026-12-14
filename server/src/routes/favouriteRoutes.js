import { Router } from 'express';
import { Favourite } from '../models/favourite.js';
import { Game } from '../models/game.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';

const router = Router();
router.use(requireAuth);

async function getDoc(userId) {
  return Favourite.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { new: true, upsert: true },
  );
}

router.get('/', async (req, res, next) => {
  try {
    const fav = await getDoc(req.user._id);
    const games = await Game.find({ _id: { $in: fav.games } }).lean();
    // preserve insertion order
    const map = new Map(games.map((g) => [String(g._id), g]));
    res.json({ games: fav.games.map((id) => map.get(String(id))).filter(Boolean) });
  } catch (err) { next(err); }
});

router.post('/:gameId', async (req, res, next) => {
  try {
    const fav = await getDoc(req.user._id);
    if (fav.games.some((g) => String(g) === String(req.params.gameId)))
      throw new HttpError(409, 'Already in favourites');
    fav.games.push(req.params.gameId);
    await fav.save();
    res.status(201).json({ message: 'Added to favourites', favourited: true });
  } catch (err) { next(err); }
});

router.delete('/:gameId', async (req, res, next) => {
  try {
    const fav = await getDoc(req.user._id);
    const before = fav.games.length;
    fav.games = fav.games.filter((g) => String(g) !== String(req.params.gameId));
    if (fav.games.length === before) throw new HttpError(404, 'Not in favourites');
    await fav.save();
    res.json({ message: 'Removed from favourites', favourited: false });
  } catch (err) { next(err); }
});

export default router;
