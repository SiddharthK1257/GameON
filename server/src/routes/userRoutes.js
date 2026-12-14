import { Router } from 'express';
import { User } from '../models/user.js';
import { Library } from '../models/library.js';
import { Review } from '../models/review.js';
import { CommunityPost } from '../models/community.js';
import { FriendRequest } from '../models/friend.js';
import { Block } from '../models/friend.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { isOnline } from '../services/realtime.js';

const router = Router();

router.get('/:username', optionalAuth, async (req, res, next) => {
  try {
    const user = await User.findOne({ username: String(req.params.username).toLowerCase() }).lean();
    if (!user) throw new HttpError(404, 'User not found');
    if (user.banned && req.user?.role !== 'admin') throw new HttpError(403, 'This account has been suspended');

    const isSelf = req.user && String(req.user._id) === String(user._id);
    const isPublic = user.privacy?.profilePublic !== false;

    if (!isSelf && !isPublic && req.user?.role !== 'admin') {
      return res.json({ user: user.publicProfile, restricted: true });
    }

    const [reviewCount, postCount] = await Promise.all([
      Review.countDocuments({ user: user._id }),
      CommunityPost.countDocuments({ author: user._id }),
    ]);

    // library (respect privacy)
    let library = null;
    if (isSelf || user.privacy?.libraryPublic) {
      const lib = await Library.findOne({ user: user._id }).select('entries').lean();
      const games = lib?.entries?.length
        ? await (await import('../models/game.js')).Game.find({ _id: { $in: lib.entries.map((e) => e.game) } })
            .select('slug title coverUrl ratingAvg')
            .lean()
        : [];
      const gameMap = new Map(games.map((g) => [String(g._id), g]));
      library = {
        gameCount: lib?.entries?.length || 0,
        totalMinutes: (lib?.entries || []).reduce((s, e) => s + (e.playtimeMinutes || 0), 0),
        games: (lib?.entries || [])
          .map((e) => ({ ...gameMap.get(String(e.game)), playtimeMinutes: e.playtimeMinutes, lastPlayedAt: e.lastPlayedAt, completion: e.completion }))
          .filter((g) => g._id)
          .sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
          .slice(0, 12),
      };
    }

    // friends (respect privacy)
    let friends = null;
    if (isSelf || user.privacy?.friendsListPublic) {
      const reqs = await FriendRequest.find({ status: 'accepted', $or: [{ requester: user._id }, { recipient: user._id }] }).lean();
      const fIds = reqs.map((r) => (String(r.requester) === String(user._id) ? r.recipient : r.requester));
      const fdocs = await User.find({ _id: { $in: fIds } }).select(User.PUBLIC_FIELDS).lean();
      friends = fdocs.map((f) => ({ ...f, online: isOnline(f._id) }));
    }

    // relationship with viewer
    let relationship = null;
    if (req.user && !isSelf) {
      const fr = await FriendRequest.findOne({
        $or: [
          { requester: req.user._id, recipient: user._id },
          { requester: user._id, recipient: req.user._id },
        ],
      }).lean();
      const blocked = await Block.findOne({ blocker: req.user._id, blocked: user._id });
      relationship = {
        status: fr ? fr.status : 'none',
        incoming: fr ? String(fr.recipient) === String(req.user._id) : false,
        requestId: fr?._id,
        blocked: !!blocked,
      };
    }

    res.json({
      user: {
        ...user.publicProfile,
        reviewCount,
        postCount,
        privacy: user.privacy,
      },
      library,
      friends,
      relationship,
      isSelf,
    });
  } catch (err) { next(err); }
});

// Reviews by this user
router.get('/:username/reviews', async (req, res, next) => {
  try {
    const user = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('_id').lean();
    if (!user) throw new HttpError(404, 'User not found');
    const reviews = await Review.find({ user: user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('game', 'slug title coverUrl')
      .lean();
    res.json({ reviews });
  } catch (err) { next(err); }
});

// Posts by this user
router.get('/:username/posts', async (req, res, next) => {
  try {
    const user = await User.findOne({ username: String(req.params.username).toLowerCase() }).select('_id').lean();
    if (!user) throw new HttpError(404, 'User not found');
    const posts = await CommunityPost.find({ author: user._id, reported: false })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('game', 'slug title coverUrl')
      .lean();
    res.json({ posts: posts.map((p) => ({ ...p, likeCount: p.likes.length, likes: undefined })) });
  } catch (err) { next(err); }
});

export default router;
