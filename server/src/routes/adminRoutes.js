import { Router } from 'express';
import { User } from '../models/user.js';
import { Game } from '../models/game.js';
import { Order } from '../models/order.js';
import { Refund } from '../models/refund.js';
import { Review } from '../models/review.js';
import { Coupon } from '../models/coupon.js';
import { Category } from '../models/category.js';
import { CommunityPost } from '../models/community.js';
import { Comment } from '../models/community.js';
import { Discussion, DiscussionReply, Group } from '../models/discussion.js';
import { Report } from '../models/report.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { syncGameRating } from '../services/reviewService.js';

const router = Router();
router.use(requireAuth, requireAdmin);

// ---- Dashboard stats ----

router.get('/stats', async (_req, res, next) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [users, games, paidOrders, revenueAgg, recentOrders, pendingRefunds, openReports, activeUsers, popularAgg, categoryAgg] = await Promise.all([
      User.countDocuments(),
      Game.countDocuments(),
      Order.countDocuments({ status: 'paid' }),
      Order.aggregate([{ $match: { status: 'paid' } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.find().sort({ createdAt: -1 }).limit(10).populate('user', 'username displayName avatarUrl').lean(),
      Refund.countDocuments({ status: 'pending' }),
      Report.countDocuments({ status: 'open' }),
      User.countDocuments({ lastActiveAt: { $gte: since } }),
      Order.aggregate([
        { $match: { status: 'paid' } },
        { $unwind: '$items' },
        { $group: { _id: '$items.game', title: { $first: '$items.title' }, units: { $sum: 1 }, revenue: { $sum: '$items.unitPrice' } } },
        { $sort: { units: -1 } },
        { $limit: 8 },
      ]),
      Order.aggregate([
        { $match: { status: 'paid' } },
        { $unwind: '$items' },
        { $lookup: { from: 'games', localField: 'items.game', foreignField: '_id', as: 'g' } },
        { $unwind: '$g' },
        { $unwind: '$g.categorySlugs' },
        { $group: { _id: '$g.categorySlugs', units: { $sum: 1 } } },
        { $sort: { units: -1 } },
        { $limit: 8 },
      ]),
    ]);

    res.json({
      totals: {
        users,
        games,
        sales: paidOrders,
        revenue: revenueAgg[0]?.total || 0,
        activeUsers,
        pendingRefunds,
        openReports,
      },
      recentOrders,
      popularGames: popularAgg,
      trendingCategories: categoryAgg,
    });
  } catch (err) { next(err); }
});

// ---- User management ----

router.get('/users', async (req, res, next) => {
  try {
    const { q, page = 1, limit = 20, banned } = req.query;
    const filter = {};
    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ username: rx }, { email: rx }, { displayName: rx }];
    }
    if (banned === '1') filter.banned = true;
    const lim = Math.min(Number(limit) || 20, 50);
    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).select('+email +banned').lean(),
      User.countDocuments(filter),
    ]);
    res.json({ users, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.put('/users/:id/ban', async (req, res, next) => {
  try {
    if (String(req.params.id) === String(req.user._id)) throw new HttpError(400, "You can't ban yourself");
    const user = await User.findByIdAndUpdate(req.params.id, { banned: !!req.body.banned }, { new: true }).select('+banned');
    if (!user) throw new HttpError(404, 'User not found');
    res.json({ message: user.banned ? 'User banned' : 'User unbanned', banned: user.banned });
  } catch (err) { next(err); }
});

router.put('/users/:id/role', async (req, res, next) => {
  try {
    const role = req.body.role === 'admin' ? 'admin' : 'user';
    if (String(req.params.id) === String(req.user._id) && role !== 'admin')
      throw new HttpError(400, "You can't demote yourself");
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true });
    if (!user) throw new HttpError(404, 'User not found');
    res.json({ message: `Role updated to ${role}`, role });
  } catch (err) { next(err); }
});

// ---- Game management ----

router.get('/games', async (req, res, next) => {
  try {
    const { q, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (q) {
      const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.title = rx;
    }
    const lim = Math.min(Number(limit) || 20, 50);
    const [games, total] = await Promise.all([
      Game.find(filter).sort({ updatedAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).lean(),
      Game.countDocuments(filter),
    ]);
    res.json({ games, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.post('/games', async (req, res, next) => {
  try {
    const { title, slug, ...rest } = req.body;
    if (!title) throw new HttpError(400, 'Title is required');
    const gameSlug = slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const exists = await Game.findOne({ slug: gameSlug });
    if (exists) throw new HttpError(409, 'A game with this slug already exists');
    const game = await Game.create({ title, slug: gameSlug, ...rest });
    res.status(201).json({ game });
  } catch (err) { next(err); }
});

router.put('/games/:id', async (req, res, next) => {
  try {
    const allowed = ['title', 'description', 'shortDescription', 'coverUrl', 'bannerUrl', 'price', 'discountPercent',
      'isFree', 'available', 'featured', 'trending', 'developer', 'publisher', 'releaseDate', 'categorySlugs', 'tags', 'platforms',
      'trailerYouTubeId', 'videos', 'sysRequirements', 'downloadSizeGb'];
    const updates = {};
    for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
    const game = await Game.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!game) throw new HttpError(404, 'Game not found');
    res.json({ game });
  } catch (err) { next(err); }
});

router.delete('/games/:id', async (req, res, next) => {
  try {
    const game = await Game.findById(req.params.id);
    if (!game) throw new HttpError(404, 'Game not found');
    game.available = false; // soft delete — orders reference it
    await game.save();
    res.json({ message: `${game.title} delisted` });
  } catch (err) { next(err); }
});

// ---- Coupons ----

router.get('/coupons', async (_req, res, next) => {
  try {
    res.json({ coupons: await Coupon.find().sort({ createdAt: -1 }).lean() });
  } catch (err) { next(err); }
});

router.post('/coupons', async (req, res, next) => {
  try {
    const { code, type, value, minSubtotal, maxDiscount, expiresAt, description } = req.body;
    if (!code || !['percent', 'flat'].includes(type) || value === undefined)
      throw new HttpError(400, 'code, type (percent|flat) and value are required');
    const coupon = await Coupon.create({ code, type, value, minSubtotal, maxDiscount, expiresAt, description });
    res.status(201).json({ coupon });
  } catch (err) { next(err); }
});

router.put('/coupons/:id', async (req, res, next) => {
  try {
    const allowed = ['active', 'value', 'minSubtotal', 'maxDiscount', 'expiresAt', 'description'];
    const updates = {};
    for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
    const coupon = await Coupon.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!coupon) throw new HttpError(404, 'Coupon not found');
    res.json({ coupon });
  } catch (err) { next(err); }
});

router.delete('/coupons/:id', async (req, res, next) => {
  try {
    await Coupon.findByIdAndDelete(req.params.id);
    res.json({ message: 'Coupon deleted' });
  } catch (err) { next(err); }
});

// ---- Categories ----

router.get('/categories', async (_req, res, next) => {
  try {
    res.json({ categories: await Category.find().sort({ order: 1 }).lean() });
  } catch (err) { next(err); }
});

router.post('/categories', async (req, res, next) => {
  try {
    const { name, slug, description, icon, accent, cover, order } = req.body;
    if (!name) throw new HttpError(400, 'Name is required');
    const category = await Category.create({
      name,
      slug: slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      description, icon, accent, cover, order,
    });
    res.status(201).json({ category });
  } catch (err) { next(err); }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    await Category.findByIdAndDelete(req.params.id);
    res.json({ message: 'Category deleted' });
  } catch (err) { next(err); }
});

// ---- Orders, refunds, payments ----

router.get('/orders', async (req, res, next) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const filter = status ? { status: String(status) } : {};
    const lim = Math.min(Number(limit) || 20, 50);
    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).populate('user', 'username displayName email').lean(),
      Order.countDocuments(filter),
    ]);
    res.json({ orders, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.get('/refunds', async (_req, res, next) => {
  try {
    const refunds = await Refund.find().sort({ createdAt: -1 }).populate('user', 'username displayName').populate('order', 'orderNumber total status').lean();
    res.json({ refunds });
  } catch (err) { next(err); }
});

router.put('/refunds/:id', async (req, res, next) => {
  try {
    const { status, adminNote } = req.body;
    if (!['approved', 'rejected', 'processed'].includes(status)) throw new HttpError(400, 'Invalid status');
    const refund = await Refund.findById(req.params.id).populate('order');
    if (!refund) throw new HttpError(404, 'Refund not found');

    refund.status = status;
    refund.adminNote = adminNote || refund.adminNote;
    refund.processedBy = req.user._id;
    refund.processedAt = new Date();
    await refund.save();

    if (status === 'processed' && refund.order) {
      refund.order.status = 'refunded';
      await refund.order.save();
      // revoke library access
      const Library = (await import('../models/library.js')).default;
      await Library.updateOne(
        { user: refund.user, 'entries.order': refund.order._id },
        { $pull: { entries: { order: refund.order._id } } },
      );
    }
    res.json({ message: `Refund ${status}`, refund });
  } catch (err) { next(err); }
});

// ---- Moderation ----

router.get('/reports', async (req, res, next) => {
  try {
    const { status = 'open' } = req.query;
    const reports = await Report.find({ status })
      .sort({ createdAt: -1 })
      .populate('reporter', 'username displayName')
      .limit(100)
      .lean();
    res.json({ reports });
  } catch (err) { next(err); }
});

// Resolve a report with an action on the target
router.put('/reports/:id', async (req, res, next) => {
  try {
    const { status, action, resolutionNote } = req.body; // action: delete-target | dismiss
    const report = await Report.findById(req.params.id);
    if (!report) throw new HttpError(404, 'Report not found');

    if (action === 'delete-target') {
      const { Comment } = await import('../models/community.js');
      if (report.targetType === 'post') await CommunityPost.findByIdAndDelete(report.targetId);
      else if (report.targetType === 'comment') await Comment.findByIdAndDelete(report.targetId);
      else if (report.targetType === 'review') {
        const review = await Review.findByIdAndDelete(report.targetId);
        if (review) await syncGameRating(review.game);
      } else if (report.targetType === 'discussion') await Discussion.findByIdAndDelete(report.targetId);
    }

    report.status = status === 'resolved' ? 'resolved' : 'dismissed';
    report.resolutionNote = resolutionNote || '';
    report.resolvedBy = req.user._id;
    await report.save();

    // unflag sibling reports on the same target if resolved by deletion
    if (action === 'delete-target') {
      await Report.updateMany(
        { targetType: report.targetType, targetId: report.targetId, status: 'open' },
        { status: 'resolved', resolutionNote: 'Target removed', resolvedBy: req.user._id },
      );
    }

    res.json({ message: `Report ${report.status}` });
  } catch (err) { next(err); }
});

router.get('/reviews/flagged', async (_req, res, next) => {
  try {
    const reviews = await Review.find({ reported: true }).sort({ reportCount: -1 }).populate('user', 'username').populate('game', 'title slug').lean();
    res.json({ reviews });
  } catch (err) { next(err); }
});

router.delete('/reviews/:id', async (req, res, next) => {
  try {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) throw new HttpError(404, 'Review not found');
    await syncGameRating(review.game);
    res.json({ message: 'Review deleted' });
  } catch (err) { next(err); }
});

export default router;
