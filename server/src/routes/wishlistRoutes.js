import { Router } from 'express';
import { Wishlist } from '../models/wishlist.js';
import { Game } from '../models/game.js';
import { Library } from '../models/library.js';
import { Cart } from '../models/cart.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { assertNotOwned } from '../services/gameService.js';
import { notify } from '../services/realtime.js';

const router = Router();
router.use(requireAuth);

async function getWishlist(userId) {
  return Wishlist.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { new: true, upsert: true },
  );
}

function finalPrice(game) {
  if (game.isFree) return 0;
  return Math.max(0, Math.round(game.price * (1 - game.discountPercent / 100)));
}

router.get('/', async (req, res, next) => {
  try {
    const wl = await getWishlist(req.user._id);
    const ids = wl.items.map((i) => i.game);
    const games = await Game.find({ _id: { $in: ids } }).lean();
    const gameMap = new Map(games.map((g) => [String(g._id), g]));

    const lib = await Library.findOne({ user: req.user._id }).select('entries.game').lean();
    const ownedIds = new Set((lib?.entries || []).map((e) => String(e.game)));

    const items = wl.items
      .map((i) => {
        const g = gameMap.get(String(i.game));
        if (!g) return null;
        const current = finalPrice(g);
        return {
          ...g,
          addedAt: i.addedAt,
          priceAtAdd: i.priceAtAdd,
          priceDropped: i.priceAtAdd > current,
          owned: ownedIds.has(String(g._id)),
        };
      })
      .filter(Boolean);

    res.json({ items });
  } catch (err) { next(err); }
});

router.post('/:gameId', async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.gameId).lean();
    if (!game) throw new HttpError(404, 'Game not found');
    await assertNotOwned(req.user._id, game._id);

    const wl = await getWishlist(req.user._id);
    if (wl.items.some((i) => String(i.game) === String(game._id)))
      throw new HttpError(409, 'Already in your wishlist');

    wl.items.push({ game: game._id, priceAtAdd: finalPrice(game) });
    await wl.save();
    notify(req.user._id, {
      type: 'system',
      title: 'Added to wishlist',
      body: `${game.title} — we'll alert you when the price drops.`,
      link: `/games/${game.slug}`,
    }).catch(() => {});
    res.status(201).json({ message: `${game.title} added to wishlist`, inWishlist: true });
  } catch (err) { next(err); }
});

router.delete('/:gameId', async (req, res, next) => {
  try {
    const wl = await getWishlist(req.user._id);
    const before = wl.items.length;
    wl.items = wl.items.filter((i) => String(i.game) !== String(req.params.gameId));
    if (wl.items.length === before) throw new HttpError(404, 'Not in your wishlist');
    await wl.save();
    const removed = await Game.findById(req.params.gameId).select('title').lean();
    notify(req.user._id, {
      type: 'system',
      title: 'Removed from wishlist',
      body: removed ? `${removed.title} was removed from your wishlist.` : 'A game was removed from your wishlist.',
      link: '/wishlist',
    }).catch(() => {});
    res.json({ message: 'Removed from wishlist', inWishlist: false });
  } catch (err) { next(err); }
});

// Move a wishlist item to cart
router.post('/:gameId/to-cart', async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.gameId).lean();
    if (!game) throw new HttpError(404, 'Game not found');
    await assertNotOwned(req.user._id, game._id);
    if (game.isFree) throw new HttpError(400, 'Free games can be claimed directly from the store');

    const wl = await getWishlist(req.user._id);
    wl.items = wl.items.filter((i) => String(i.game) !== String(game._id));
    await wl.save();

    // to-cart notification
    notify(req.user._id, {
      type: 'system',
      title: 'Moved to cart',
      body: `${game.title} was moved from your wishlist to the cart.`,
      link: '/cart',
    }).catch(() => {});

    const cart = await Cart.findOneAndUpdate(
      { user: req.user._id },
      { $setOnInsert: { user: req.user._id, items: [] } },
      { new: true, upsert: true },
    );
    if (!cart.items.some((i) => String(i.game) === String(game._id))) {
      cart.items.push({ game: game._id, edition: 'Standard', priceAtAdd: finalPrice(game) });
      await cart.save();
    }
    res.json({ message: `${game.title} moved to cart` });
  } catch (err) { next(err); }
});

export default router;
