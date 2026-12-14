import { Router } from 'express';
import { Notification } from '../models/notification.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, unread } = req.query;
    const lim = Math.min(Number(limit) || 20, 50);
    const filter = { user: req.user._id };
    if (unread === '1') filter.read = false;

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip((Number(page) - 1) * lim).limit(lim).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ user: req.user._id, read: false }),
    ]);

    res.json({ notifications, total, unreadCount, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.get('/unread-count', async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({ user: req.user._id, read: false });
    res.json({ unreadCount });
  } catch (err) { next(err); }
});

router.post('/:id/read', async (req, res, next) => {
  try {
    await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
    res.json({ message: 'Marked as read' });
  } catch (err) { next(err); }
});

router.post('/read-all', async (req, res, next) => {
  try {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    res.json({ message: 'All notifications marked as read' });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
    res.json({ message: 'Notification deleted' });
  } catch (err) { next(err); }
});

router.delete('/', async (req, res, next) => {
  try {
    await Notification.deleteMany({ user: req.user._id });
    res.json({ message: 'All notifications deleted' });
  } catch (err) { next(err); }
});

// Preferences live on the user document
router.put('/preferences', async (req, res, next) => {
  try {
    req.user.notificationPrefs = { ...req.user.notificationPrefs, ...req.body };
    await req.user.save({ validateBeforeSave: false });
    res.json({ notificationPrefs: req.user.notificationPrefs });
  } catch (err) { next(err); }
});

export default router;
