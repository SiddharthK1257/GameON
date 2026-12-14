import { Router } from 'express';
import { Game } from '../models/game.js';
import { Category } from '../models/category.js';
import { Review } from '../models/review.js';
import { User } from '../models/user.js';
import { Library } from '../models/library.js';
import { Wishlist } from '../models/wishlist.js';
import { Discussion, DiscussionReply } from '../models/discussion.js';
import { GameActivity } from '../models/gameActivity.js';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify } from '../services/realtime.js';
import { syncGameRating } from '../services/reviewService.js';

const router = Router();

const SORTS = {
  popularity: { ownersCount: -1, ratingAvg: -1 },
  newest: { releaseDate: -1 },
  price_asc: { finalPriceSort: 1, price: 1 },
  price_desc: { finalPriceSort: -1, price: -1 },
  rating: { ratingAvg: -1, ratingCount: -1 },
  title: { title: 1 },
  release_asc: { releaseDate: 1 },
  discount: { discountPercent: -1, price: -1 },
};

// GET /api/games — browse with filters, sort, pagination
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const {
      q, category, cats, minPrice, maxPrice, free, paid, minRating,
      releasedAfter, releasedBefore, multiplayer, singleplayer, platform,
      onSale, sort = 'popularity', page = 1, limit = 24, featured, trending,
      developer, publisher, slugs,
    } = req.query;

    const filter = { available: true };

    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ title: rx }, { developer: rx }, { publisher: rx }, { shortDescription: rx }];
    }
    if (slugs) filter.slug = { $in: String(slugs).split(',').filter(Boolean).slice(0, 24) };
    if (category) filter.categorySlugs = String(category);
    if (cats) filter.categorySlugs = { $all: String(cats).split(',').filter(Boolean) };
    if (developer) filter.developer = new RegExp(String(developer).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (publisher) filter.publisher = new RegExp(String(publisher).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    if (free === '1') filter.isFree = true;
    if (paid === '1') filter.isFree = false;
    if (minPrice !== undefined || maxPrice !== undefined) {
      filter.$and = filter.$and || [];
      const priceCond = {};
      if (minPrice !== undefined) priceCond.$gte = Number(minPrice) || 0;
      if (maxPrice !== undefined) priceCond.$lte = Number(maxPrice) || 999999;
      filter.$and.push({ $expr: { $let: { vars: { fp: { $round: [{ $multiply: ['$price', { $subtract: [1, { $divide: ['$discountPercent', 100] }] }] }] } }, in: priceCond } } });
    }
    if (minRating) filter.ratingAvg = { $gte: Number(minRating) };
    if (releasedAfter) filter.releaseDate = { ...(filter.releaseDate || {}), $gte: new Date(String(releasedAfter)) };
    if (releasedBefore) filter.releaseDate = { ...(filter.releaseDate || {}), $lte: new Date(String(releasedBefore)) };
    if (multiplayer === '1') filter.multiplayer = true;
    if (singleplayer === '1') filter.singlePlayer = true;
    if (platform) filter.platforms = String(platform);
    if (onSale === '1') { filter.isFree = false; filter.discountPercent = { $gt: 0 }; }
    if (featured === '1') filter.featured = true;
    if (trending === '1') filter.trending = true;

    const lim = Math.min(Number(limit) || 24, 60);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * lim;
    const sortSpec = SORTS[sort] || SORTS.popularity;

    // For price sorting we compute finalPrice via aggregate; otherwise plain find is faster
    if (sort === 'price_asc' || sort === 'price_desc') {
      const pipeline = [
        { $match: filter },
        { $addFields: { finalPriceSort: { $round: [{ $multiply: ['$price', { $subtract: [1, { $divide: ['$discountPercent', 100] }] }] }] } } },
        { $sort: sortSpec },
        { $skip: skip },
        { $limit: lim },
      ];
      const [games, total] = await Promise.all([
        Game.aggregate(pipeline),
        Game.countDocuments(filter),
      ]);
      return res.json({ games, total, page: Number(page), pages: Math.ceil(total / lim) });
    }

    const [games, total] = await Promise.all([
      Game.find(filter).sort(sortSpec).skip(skip).limit(lim).lean(),
      Game.countDocuments(filter),
    ]);
    res.json({ games, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

// GET /api/games/:slug — details (with related + ownership info)
router.get('/:slug', optionalAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).lean();
    if (!game) throw new HttpError(404, 'Game not found');

    // record a view for logged-in users (powers Recently Viewed + recommendations)
    if (req.user) {
      GameActivity.create({ user: req.user._id, game: game._id, action: 'viewed' }).catch(() => {});
    }

    const related = await Game.find({
      _id: { $ne: game._id },
      categorySlugs: { $in: game.categorySlugs || [] },
      available: true,
    })
      .sort({ ratingAvg: -1 })
      .limit(6)
      .select('slug title coverUrl price discountPercent isFree ratingAvg ratingCount categorySlugs')
      .lean();

    let owned = false;
    let wishlisted = false;
    let favourited = false;
    let following = false;
    if (req.user) {
      const [lib, wl, fav] = await Promise.all([
        Library.findOne({ user: req.user._id, 'entries.game': game._id }).lean(),
        Wishlist.findOne({ user: req.user._id, 'items.game': game._id }).lean(),
        (await import('../models/favourite.js')).default.findOne({ user: req.user._id, games: game._id }).lean(),
      ]);
      owned = !!lib;
      wishlisted = !!wl;
      favourited = !!fav;
      following = !!wl; // in this build following == wishlisted; kept separate for future feed events
    }

    res.json({ game, related, owned, wishlisted, favourited, following });
  } catch (err) { next(err); }
});

// ---- Reviews ----

router.get('/:slug/reviews', async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).select('_id').lean();
    if (!game) throw new HttpError(404, 'Game not found');
    const { sort = 'recent', page = 1, limit = 10 } = req.query;
    const lim = Math.min(Number(limit) || 10, 50);
    const sortSpec = sort === 'helpful' ? { helpfulCount: -1, createdAt: -1 } : { createdAt: -1 };
    const [reviews, total] = await Promise.all([
      Review.find({ game: game._id, reported: false }).sort(sortSpec).skip((Number(page) - 1) * lim).limit(lim).populate('user', User.PUBLIC_FIELDS).lean(),
      Review.countDocuments({ game: game._id, reported: false }),
    ]);
    res.json({ reviews, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.post('/:slug/reviews', requireAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).lean();
    if (!game) throw new HttpError(404, 'Game not found');

    const existing = await Review.findOne({ game: game._id, user: req.user._id }).lean();
    if (existing) throw new HttpError(409, 'You have already reviewed this game — edit your existing review instead');

    const lib = await Library.findOne({ user: req.user._id, 'entries.game': game._id }).lean();
    const review = await Review.create({
      game: game._id,
      user: req.user._id,
      rating: Number(req.body.rating),
      body: req.body.body,
      verifiedOwner: !!lib,
    });
    await syncGameRating(game._id);
    const populated = await Review.findById(review._id).populate('user', User.PUBLIC_FIELDS).lean();
    res.status(201).json({ review: populated });
  } catch (err) { next(err); }
});

router.put('/:slug/reviews/:reviewId', requireAuth, async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) throw new HttpError(404, 'Review not found');
    if (String(review.user) !== String(req.user._id)) throw new HttpError(403, 'You can only edit your own review');
    if (req.body.rating !== undefined) review.rating = Number(req.body.rating);
    if (req.body.body !== undefined) review.body = req.body.body;
    await review.save();
    await syncGameRating(review.game);
    const populated = await Review.findById(review._id).populate('user', User.PUBLIC_FIELDS).lean();
    res.json({ review: populated });
  } catch (err) { next(err); }
});

router.delete('/:slug/reviews/:reviewId', requireAuth, async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) throw new HttpError(404, 'Review not found');
    if (String(review.user) !== String(req.user._id) && req.user.role !== 'admin')
      throw new HttpError(403, 'You can only delete your own review');
    await review.deleteOne();
    await syncGameRating(review.game);
    res.json({ message: 'Review deleted' });
  } catch (err) { next(err); }
});

router.post('/:slug/reviews/:reviewId/helpful', requireAuth, async (req, res, next) => {
  try {
    const review = await Review.findById(req.params.reviewId);
    if (!review) throw new HttpError(404, 'Review not found');
    const uid = req.user._id;
    const idx = review.helpfulBy.findIndex((u) => String(u) === String(uid));
    if (idx >= 0) {
      review.helpfulBy.splice(idx, 1);
      review.helpfulCount = Math.max(0, review.helpfulCount - 1);
    } else {
      review.helpfulBy.push(uid);
      review.helpfulCount += 1;
      if (String(review.user) !== String(uid)) {
        notify(review.user, {
          type: 'comment',
          title: 'Your review was marked helpful',
          body: `${req.user.username} found your review helpful`,
          link: `/games/${req.params.slug}`,
        }).catch(() => {});
      }
    }
    await review.save();
    res.json({ helpfulCount: review.helpfulCount, helpful: idx < 0 });
  } catch (err) { next(err); }
});

// ---- Discussions (per-game) ----

router.get('/:slug/discussions', async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).select('_id').lean();
    if (!game) throw new HttpError(404, 'Game not found');
    const { page = 1, limit = 15, category } = req.query;
    const lim = Math.min(Number(limit) || 15, 50);
    const filter = { game: game._id };
    if (category) filter.category = String(category);
    const [discussions, total] = await Promise.all([
      Discussion.find(filter).sort({ pinned: -1, createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).populate('author', User.PUBLIC_FIELDS).lean(),
      Discussion.countDocuments(filter),
    ]);
    res.json({ discussions, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.post('/:slug/discussions', requireAuth, async (req, res, next) => {
  try {
    const game = await Game.findOne({ slug: req.params.slug }).select('_id').lean();
    if (!game) throw new HttpError(404, 'Game not found');
    const d = await Discussion.create({
      game: game._id,
      author: req.user._id,
      title: req.body.title,
      body: req.body.body,
      category: req.body.category || 'general',
    });
    const populated = await Discussion.findById(d._id).populate('author', User.PUBLIC_FIELDS).lean();
    res.status(201).json({ discussion: populated });
  } catch (err) { next(err); }
});

router.get('/discussions/:id', async (req, res, next) => {
  try {
    const d = await Discussion.findById(req.params.id).populate('author', User.PUBLIC_FIELDS).lean();
    if (!d) throw new HttpError(404, 'Discussion not found');
    const replies = await DiscussionReply.find({ discussion: d._id })
      .sort({ createdAt: 1 })
      .populate('author', User.PUBLIC_FIELDS)
      .lean();
    res.json({ discussion: d, replies });
  } catch (err) { next(err); }
});

router.post('/discussions/:id/replies', requireAuth, async (req, res, next) => {
  try {
    const d = await Discussion.findById(req.params.id);
    if (!d) throw new HttpError(404, 'Discussion not found');
    if (d.locked) throw new HttpError(403, 'This discussion is locked');
    const reply = await DiscussionReply.create({
      discussion: d._id,
      author: req.user._id,
      body: req.body.body,
    });
    d.replyCount += 1;
    await d.save();
    if (String(d.author) !== String(req.user._id)) {
      notify(d.author, {
        type: 'reply',
        title: `New reply in "${d.title.slice(0, 40)}"`,
        body: `${req.user.username} replied to your discussion`,
        link: `/discussions/${d._id}`,
      }).catch(() => {});
    }
    const populated = await DiscussionReply.findById(reply._id).populate('author', User.PUBLIC_FIELDS).lean();
    res.status(201).json({ reply: populated });
  } catch (err) { next(err); }
});

router.post('/discussions/:id/upvote', requireAuth, async (req, res, next) => {
  try {
    const d = await Discussion.findById(req.params.id);
    if (!d) throw new HttpError(404, 'Discussion not found');
    const uid = req.user._id;
    const idx = d.upvotes.findIndex((u) => String(u) === String(uid));
    if (idx >= 0) d.upvotes.splice(idx, 1);
    else d.upvotes.push(uid);
    await d.save();
    res.json({ upvotes: d.upvotes.length, upvoted: idx < 0 });
  } catch (err) { next(err); }
});

// GET /api/games/meta/filters — category list + price range for filter UI
router.get('/meta/filters', async (_req, res, next) => {
  try {
    const [categories, agg] = await Promise.all([
      Category.find().sort({ order: 1 }).lean(),
      Game.aggregate([{ $match: { available: true } }, { $group: { _id: null, min: { $min: '$price' }, max: { $max: '$price' } } }]),
    ]);
    res.json({
      categories,
      priceRange: { min: agg[0]?.min ?? 0, max: agg[0]?.max ?? 10000 },
    });
  } catch (err) { next(err); }
});

export default router;
