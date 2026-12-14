import { Router } from 'express';
import { Category } from '../models/category.js';
import { Game } from '../models/game.js';
import { CATEGORIES } from '../seed/catalog.js';

const router = Router();
const CURATED_COVERS = new Map(CATEGORIES.map((c) => [c.slug, c.cover]));

router.get('/', async (_req, res, next) => {
  try {
    const categories = await Category.find().sort({ order: 1 }).lean();
    // count games per category (denormalized slugs)
    const counts = await Game.aggregate([
      { $unwind: '$categorySlugs' },
      { $group: { _id: '$categorySlugs', count: { $sum: 1 } } },
    ]);
    const countMap = Object.fromEntries(counts.map((c) => [c._id, c.count]));

    // self-heal: any category still missing cover artwork (e.g. a database
    // seeded before covers existed) inherits the banner of that genre's
    // top-rated game, and the repair is persisted so it runs only once.
    // NOTE: $unwind before $group — grouping on the raw array field would key
    // groups by the whole array (e.g. ["action","rpg"]) instead of one slug,
    // so the per-slug lookup below would never match and the repair would
    // silently do nothing on every request.
    const noCover = categories.filter((c) => !c.cover);
    if (noCover.length) {
      const tops = await Game.aggregate([
        { $match: { categorySlugs: { $in: noCover.map((c) => c.slug) } } },
        { $unwind: '$categorySlugs' },
        { $match: { categorySlugs: { $in: noCover.map((c) => c.slug) } } },
        { $sort: { ratingAvg: -1, ownersCount: -1 } },
        { $group: { _id: '$categorySlugs', media: { $push: { banner: '$bannerUrl', cover: '$coverUrl' } } } },
      ]);
      const derived = Object.fromEntries(
        tops.map((t) => [t._id, t.media?.[0]?.banner || t.media?.[0]?.cover || '']),
      );
      await Promise.all(
        noCover.map((c) => {
          const url = CURATED_COVERS.get(c.slug) || derived[c.slug];
          if (!url) return null;
          c.cover = url;
          return Category.updateOne({ _id: c._id }, { $set: { cover: url } });
        }),
      );
    }

    res.json({ categories: categories.map((c) => ({ ...c, gameCount: countMap[c.slug] || 0 })) });
  } catch (err) { next(err); }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const category = await Category.findOne({ slug: req.params.slug }).lean();
    if (!category) return res.status(404).json({ message: 'Category not found' });
    // same self-heal as the list route, so a category opened directly (before
    // /api/categories ever ran) still gets artwork persisted for next time.
    if (!category.cover) {
      let url = CURATED_COVERS.get(category.slug) || '';
      if (!url) {
        const top = await Game.findOne({ categorySlugs: category.slug })
          .sort({ ratingAvg: -1, ownersCount: -1 })
          .select('bannerUrl coverUrl')
          .lean();
        url = top?.bannerUrl || top?.coverUrl || '';
      }
      if (url) {
        category.cover = url;
        await Category.updateOne({ _id: category._id }, { $set: { cover: url } });
      }
    }
    const games = await Game.find({ categorySlugs: category.slug, available: true })
      .sort({ ratingAvg: -1, ownersCount: -1 })
      .limit(60)
      .lean();
    res.json({ category, games });
  } catch (err) { next(err); }
});

export default router;
