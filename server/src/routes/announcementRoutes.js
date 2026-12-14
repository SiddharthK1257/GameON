import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { Announcement, AnnouncementRead } from '../models/announcement.js';
import { requireAuth, requireAdmin, optionalAuth } from '../middleware/auth.js';

const router = Router();

// public: published announcements (news page)
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const { page = 1, limit = 12, badge } = req.query;
    const lim = Math.min(Number(limit) || 12, 50);
    const now = new Date();
    const filter = {
      published: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
      ],
    };
    if (badge) filter.badge = String(badge);

    const [announcements, total] = await Promise.all([
      Announcement.find(filter).sort({ publishedAt: -1, createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).lean(),
      Announcement.countDocuments(filter),
    ]);

    // attach read state for logged-in users
    let readSet = new Set();
    if (req.user && announcements.length) {
      const reads = await AnnouncementRead.find({
        user: req.user._id,
        announcement: { $in: announcements.map((a) => a._id) },
      }).lean();
      readSet = new Set(reads.map((r) => String(r.announcement)));
    }

    res.json({
      announcements: announcements.map((a) => ({ ...a, read: readSet.has(String(a._id)) })),
      total,
      page: Number(page),
      pages: Math.ceil(total / lim),
    });
  } catch (err) { next(err); }
});

// public: the popup announcement — newest unread important one, or none
router.get('/popup', optionalAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const filter = {
      published: true,
      important: true,
      $and: [
        { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
        { $or: [{ endsAt: null }, { endsAt: { $gte: now } }] },
      ],
    };
    const candidates = await Announcement.find(filter).sort({ publishedAt: -1 }).limit(10).lean();
    if (!candidates.length) return res.json({ announcement: null });

    if (req.user) {
      const reads = await AnnouncementRead.find({
        user: req.user._id,
        announcement: { $in: candidates.map((a) => a._id) },
      }).lean();
      const readSet = new Set(reads.map((r) => String(r.announcement)));
      const unread = candidates.find((a) => !readSet.has(String(a._id)));
      return res.json({ announcement: unread || null });
    }
    // anonymous visitors: session handles "shown once" client-side; show newest
    return res.json({ announcement: candidates[0] });
  } catch (err) { next(err); }
});

// mark read (dismissed / opened) — per user
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    await AnnouncementRead.updateOne(
      { user: req.user._id, announcement: req.params.id },
      { $setOnInsert: { user: req.user._id, announcement: req.params.id } },
      { upsert: true },
    );
    res.json({ message: 'Marked as read' });
  } catch (err) { next(err); }
});

// ---- admin ----
const adminLimiter = rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false });
const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin, adminLimiter);

adminRouter.get('/all', async (req, res, next) => {
  try {
    const { page = 1, limit = 30 } = req.query;
    const lim = Math.min(Number(limit) || 30, 100);
    const [announcements, total] = await Promise.all([
      Announcement.find().sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).lean(),
      Announcement.countDocuments(),
    ]);
    res.json({ announcements, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

adminRouter.post('/', async (req, res, next) => {
  try {
    const { title } = req.body;
    if (!title) return res.status(400).json({ message: 'Title is required' });
    const announcement = await Announcement.create({
      ...req.body,
      createdBy: req.user._id,
      publishedAt: req.body.published ? new Date() : undefined,
    });
    res.status(201).json({ announcement });
  } catch (err) { next(err); }
});

adminRouter.put('/:id', async (req, res, next) => {
  try {
    const allowed = ['title', 'body', 'imageUrl', 'badge', 'link', 'important', 'published', 'startsAt', 'endsAt'];
    const updates = {};
    for (const k of allowed) if (req.body[k] !== undefined) updates[k] = req.body[k];
    // stamp publish time on first publish
    if (updates.published) {
      const existing = await Announcement.findById(req.params.id).lean();
      if (existing && !existing.publishedAt) updates.publishedAt = new Date();
    }
    const announcement = await Announcement.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!announcement) return res.status(404).json({ message: 'Announcement not found' });
    res.json({ announcement });
  } catch (err) { next(err); }
});

adminRouter.delete('/:id', async (req, res, next) => {
  try {
    const a = await Announcement.findByIdAndDelete(req.params.id);
    if (!a) return res.status(404).json({ message: 'Announcement not found' });
    await AnnouncementRead.deleteMany({ announcement: a._id });
    res.json({ message: 'Announcement deleted' });
  } catch (err) { next(err); }
});

router.use('/admin', adminRouter);

export default router;
