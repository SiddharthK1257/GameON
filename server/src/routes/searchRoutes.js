import { Router } from 'express';
import { Game } from '../models/game.js';
import { User } from '../models/user.js';
import { Group } from '../models/discussion.js';
import { CommunityPost } from '../models/community.js';
import { Discussion } from '../models/discussion.js';
import { optionalAuth } from '../middleware/auth.js';

const router = Router();

function rx(s) {
  return new RegExp(String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

// GET /api/search?q=… — global search across games, users, groups, posts
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ games: [], users: [], groups: [], posts: [], discussions: [] });
    const pattern = rx(q);
    const limit = Math.min(Number(req.query.limit) || 6, 12);

    const [games, users, groups, posts, discussions] = await Promise.all([
      Game.find({ available: true, $or: [{ title: pattern }, { developer: pattern }, { publisher: pattern }, { tags: pattern }] })
        .sort({ ownersCount: -1 }).limit(limit)
        .select('slug title coverUrl price discountPercent isFree ratingAvg ratingCount categorySlugs')
        .lean(),
      req.user
        ? User.find({ $or: [{ username: pattern }, { displayName: pattern }] })
            .limit(limit).select(User.PUBLIC_FIELDS).lean()
        : Promise.resolve([]),
      Group.find({ $or: [{ name: pattern }, { description: pattern }] })
        .limit(limit).select('slug name description memberCount').lean(),
      CommunityPost.find({ reported: false, body: pattern })
        .sort({ createdAt: -1 }).limit(limit)
        .populate('author', 'username displayName avatarUrl')
        .select('body createdAt author')
        .lean(),
      Discussion.find({ $or: [{ title: pattern }, { body: pattern }] })
        .sort({ createdAt: -1 }).limit(limit)
        .populate('author', 'username displayName avatarUrl')
        .select('title createdAt author game')
        .lean(),
    ]);

    res.json({ games, users, groups, posts, discussions });
  } catch (err) { next(err); }
});

export default router;
