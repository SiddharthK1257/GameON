import { Router } from 'express';
import { Cart } from '../models/cart.js';
import { Game } from '../models/game.js';
import { Library } from '../models/library.js';
import { Coupon } from '../models/coupon.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { assertNotOwned } from '../services/gameService.js';
import { notify } from '../services/realtime.js';

const router = Router();
router.use(requireAuth);

const TAX_RATE = 0.0; // GST-inclusive pricing; kept as a field for future use

function finalPrice(game, editionName) {
  if (game.isFree) return 0;
  const base = editionName && editionName !== 'Standard'
    ? (game.editions?.find((e) => e.name === editionName)?.price ?? game.price)
    : game.price;
  const pct = editionName && editionName !== 'Standard'
    ? (game.editions?.find((e) => e.name === editionName)?.discountPercent ?? game.discountPercent)
    : game.discountPercent;
  return Math.max(0, Math.round(base * (1 - pct / 100)));
}

async function getCart(userId) {
  return Cart.findOneAndUpdate({ user: userId }, { $setOnInsert: { user: userId } }, { new: true, upsert: true });
}

// Detailed cart summary with totals — reused by checkout
export async function buildCartSummary(userId) {
  const cart = await getCart(userId);
  // prune games that are no longer available
  const ids = cart.items.map((i) => i.game);
  const games = await Game.find({ _id: { $in: ids } }).lean();
  const gameMap = new Map(games.map((g) => [String(g._id), g]));

  const lib = await Library.findOne({ user: userId }).select('entries.game').lean();
  const ownedIds = new Set((lib?.entries || []).map((e) => String(e.game)));

  const items = [];
  const removedOwned = [];
  for (const entry of cart.items) {
    const g = gameMap.get(String(entry.game));
    if (!g) continue;
    if (ownedIds.has(String(g._id))) {
      removedOwned.push(g.title);
      continue;
    }
    const unit = finalPrice(g, entry.edition);
    const original = entry.edition && entry.edition !== 'Standard'
      ? (g.editions?.find((e) => e.name === entry.edition)?.price ?? g.price)
      : g.price;
    items.push({
      gameId: g._id,
      slug: g.slug,
      title: g.title,
      coverUrl: g.coverUrl,
      edition: entry.edition,
      unitPrice: unit,
      originalPrice: original,
      discountPercent: g.discountPercent,
      isFree: g.isFree,
      addedAt: entry.addedAt,
    });
  }

  if (removedOwned.length) {
    cart.items = cart.items.filter((i) => {
      const g = gameMap.get(String(i.game));
      return g && !ownedIds.has(String(g._id));
    });
    await cart.save();
  }

  const subtotal = items.reduce((s, i) => s + i.unitPrice, 0);
  const originalSubtotal = items.reduce((s, i) => s + i.originalPrice, 0);
  const itemDiscount = originalSubtotal - subtotal;

  let couponDiscount = 0;
  let couponInfo = null;
  if (cart.couponCode) {
    const coupon = await Coupon.findOne({ code: cart.couponCode });
    const check = coupon ? coupon.isValid(subtotal) : { ok: false, reason: 'Invalid coupon' };
    if (check.ok) {
      couponDiscount = coupon.type === 'percent'
        ? Math.min(Math.round((subtotal * coupon.value) / 100), coupon.maxDiscount || Infinity)
        : Math.min(coupon.value, subtotal);
      couponInfo = { code: coupon.code, type: coupon.type, value: coupon.value, description: coupon.description };
    } else {
      couponDiscount = 0;
      couponInfo = { code: cart.couponCode, error: check.reason };
      cart.couponCode = null;
      await cart.save();
    }
  }

  const afterCoupon = Math.max(0, subtotal - couponDiscount);
  const tax = Math.round(afterCoupon * TAX_RATE);
  const total = afterCoupon + tax;

  return {
    items,
    subtotal,
    itemDiscount,
    coupon: couponInfo,
    couponDiscount,
    tax,
    total,
    count: items.length,
  };
}

router.get('/', async (req, res, next) => {
  try {
    res.json(await buildCartSummary(req.user._id));
  } catch (err) { next(err); }
});

router.post('/coupon', async (req, res, next) => {
  try {
    const code = String(req.body.code || '').trim().toUpperCase();
    if (!code) throw new HttpError(400, 'Enter a coupon code');
    const cart = await getCart(req.user._id);
    cart.couponCode = code; // validated inside buildCartSummary against live subtotal
    await cart.save();
    const summary = await buildCartSummary(req.user._id);
    if (summary.coupon?.error) {
      res.status(400).json({ message: summary.coupon.error, ...summary });
    } else {
      res.json({ message: `Coupon ${code} applied`, ...summary });
    }
  } catch (err) { next(err); }
});

router.delete('/coupon', async (req, res, next) => {
  try {
    const cart = await getCart(req.user._id);
    cart.couponCode = null;
    await cart.save();
    res.json(await buildCartSummary(req.user._id));
  } catch (err) { next(err); }
});

router.post('/:gameId', async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.gameId).lean();
    if (!game) throw new HttpError(404, 'Game not found');
    if (game.isFree) throw new HttpError(400, 'Free games are claimed directly — no cart needed');
    await assertNotOwned(req.user._id, game._id);

    const cart = await getCart(req.user._id);
    const edition = req.body.edition || 'Standard';
    if (cart.items.some((i) => String(i.game) === String(game._id)))
      throw new HttpError(409, 'This game is already in your cart');

    cart.items.push({ game: game._id, edition, priceAtAdd: finalPrice(game, edition) });
    await cart.save();
    notify(req.user._id, {
      type: 'system',
      title: 'Added to cart',
      body: `${game.title} (${edition}) was added to your cart.`,
      link: '/cart',
    }).catch(() => {});
    res.status(201).json({ message: `${game.title} added to cart`, count: cart.items.length });
  } catch (err) { next(err); }
});

router.delete('/:gameId', async (req, res, next) => {
  try {
    const cart = await getCart(req.user._id);
    const before = cart.items.length;
    cart.items = cart.items.filter((i) => String(i.game) !== String(req.params.gameId));
    if (cart.items.length === before) throw new HttpError(404, 'Not in your cart');
    await cart.save();
    const removed = await Game.findById(req.params.gameId).select('title slug').lean();
    notify(req.user._id, {
      type: 'system',
      title: 'Removed from cart',
      body: removed ? `${removed.title} was removed from your cart.` : 'A game was removed from your cart.',
      link: '/cart',
    }).catch(() => {});
    res.json({ message: 'Removed from cart' });
  } catch (err) { next(err); }
});

export default router;
