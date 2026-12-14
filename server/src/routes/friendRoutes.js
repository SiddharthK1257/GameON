import { Router } from 'express';
import { User } from '../models/user.js';
import { FriendRequest, Block } from '../models/friend.js';
import { Library } from '../models/library.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify, isOnline } from '../services/realtime.js';

const router = Router();
router.use(requireAuth);

async function friendIds(userId) {
  const reqs = await FriendRequest.find({
    status: 'accepted',
    $or: [{ requester: userId }, { recipient: userId }],
  }).lean();
  return reqs.map((r) => (String(r.requester) === String(userId) ? String(r.recipient) : String(r.requester)));
}

async function blockedIds(userId) {
  const blocks = await Block.find({ blocker: userId }).lean();
  return blocks.map((b) => String(b.blocked));
}

// Search users (excludes self, blocked, already-friends)
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ users: [] });
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [fIds, bIds] = await Promise.all([friendIds(req.user._id), blockedIds(req.user._id)]);
    const users = await User.find({
      $or: [{ username: rx }, { displayName: rx }],
      _id: { $nin: [req.user._id, ...fIds, ...bIds] },
    })
      .limit(10)
      .select(User.PUBLIC_FIELDS)
      .lean();
    res.json({ users: users.map((u) => ({ ...u, online: isOnline(u._id) })) });
  } catch (err) { next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const fIds = await friendIds(req.user._id);
    const friends = await User.find({ _id: { $in: fIds } })
      .select(User.PUBLIC_FIELDS)
      .lean();

    // recently played games for each friend
    const libs = await Library.find({ user: { $in: fIds } })
      .select('user entries.game entries.lastPlayedAt entries.playtimeMinutes')
      .populate('entries.game', 'slug title coverUrl')
      .lean();
    const libMap = new Map(libs.map((l) => [String(l.user), l]));

    const bIds = await blockedIds(req.user._id);

    const friendsOut = friends
      .map((f) => {
        const lib = libMap.get(String(f._id));
        const recent = (lib?.entries || [])
          .filter((e) => e.lastPlayedAt && e.game)
          .sort((a, b) => new Date(b.lastPlayedAt) - new Date(a.lastPlayedAt))
          .slice(0, 3)
          .map((e) => e.game);
        return {
          ...f,
          online: isOnline(f._id),
          recentlyPlayed: recent,
          blocked: bIds.includes(String(f._id)),
        };
      })
      .sort((a, b) => (b.online === a.online ? new Date(b.lastActiveAt) - new Date(a.lastActiveAt) : b.online ? 1 : -1));

    res.json({ friends: friendsOut });
  } catch (err) { next(err); }
});

router.get('/requests', async (req, res, next) => {
  try {
    const [incoming, outgoing] = await Promise.all([
      FriendRequest.find({ recipient: req.user._id, status: 'pending' }).populate('requester', User.PUBLIC_FIELDS).lean(),
      FriendRequest.find({ requester: req.user._id, status: 'pending' }).populate('recipient', User.PUBLIC_FIELDS).lean(),
    ]);
    res.json({
      incoming: incoming.map((r) => ({ id: r._id, user: { ...r.requester, online: isOnline(r.requester._id) }, createdAt: r.createdAt })),
      outgoing: outgoing.map((r) => ({ id: r._id, user: { ...r.recipient, online: isOnline(r.recipient._id) }, createdAt: r.createdAt })),
    });
  } catch (err) { next(err); }
});

// Suggestions: friends-of-friends + recently active users
router.get('/suggestions', async (req, res, next) => {
  try {
    const fIds = await friendIds(req.user._id);
    const bIds = await blockedIds(req.user._id);
    const handled = new Set([String(req.user._id), ...fIds, ...bIds]);

    const pending = await FriendRequest.find({
      status: 'pending',
      $or: [{ requester: req.user._id }, { recipient: req.user._id }],
    }).lean();
    pending.forEach((p) => {
      handled.add(String(p.requester));
      handled.add(String(p.recipient));
    });

    // friends-of-friends: accepted edges touching one of my friends
    const friendEdges = await FriendRequest.find({
      status: 'accepted',
      $or: [{ requester: { $in: fIds } }, { recipient: { $in: fIds } }],
    }).lean();

    const mutualCount = new Map();
    for (const edge of friendEdges) {
      for (const side of ['requester', 'recipient']) {
        const me = String(edge[side]);
        const other = String(edge[side === 'requester' ? 'recipient' : 'requester']);
        if (me === other || fIds.includes(other) || handled.has(other)) continue;
        if (!fIds.includes(me)) continue; // only edges through my friends
        mutualCount.set(other, (mutualCount.get(other) || 0) + 1);
      }
    }

    let candidates = [];
    if (mutualCount.size) {
      candidates = await User.find({ _id: { $in: [...mutualCount.keys()] } })
        .limit(10)
        .select(User.PUBLIC_FIELDS)
        .lean();
    }
    if (candidates.length < 6) {
      const exclude = [...handled, ...candidates.map((c) => String(c._id))];
      const active = await User.find({ _id: { $nin: exclude }, banned: false })
        .sort({ lastActiveAt: -1 })
        .limit(6 - candidates.length)
        .select(User.PUBLIC_FIELDS)
        .lean();
      candidates.push(...active);
    }

    res.json({
      suggestions: candidates.map((u) => ({
        ...u,
        online: isOnline(u._id),
        mutualFriends: mutualCount.get(String(u._id)) || 0,
      })),
    });
  } catch (err) { next(err); }
});

router.post('/request', async (req, res, next) => {
  try {
    const targetId = String(req.body.userId);
    if (!targetId) throw new HttpError(400, 'userId is required');
    if (targetId === String(req.user._id)) throw new HttpError(400, "You can't friend yourself");

    const target = await User.findById(targetId);
    if (!target) throw new HttpError(404, 'User not found');

    const blocked = await Block.findOne({ $or: [
      { blocker: req.user._id, blocked: targetId },
      { blocker: targetId, blocked: req.user._id },
    ] });
    if (blocked) throw new HttpError(403, 'This friend request cannot be sent');

    const existing = await FriendRequest.findOne({
      $or: [
        { requester: req.user._id, recipient: targetId },
        { requester: targetId, recipient: req.user._id },
      ],
    });
    if (existing) {
      if (existing.status === 'pending' && String(existing.requester) === targetId) {
        // they already asked us — accept it
        existing.status = 'accepted';
        await existing.save();
        notify(targetId, { type: 'friend_accepted', title: 'Friend added', body: `${req.user.username} accepted your friend request`, link: '/friends' }).catch(() => {});
        return res.json({ message: `You are now friends with ${target.username}`, status: 'accepted' });
      }
      throw new HttpError(409, existing.status === 'pending' ? 'Friend request already sent' : `Already ${existing.status === 'accepted' ? 'friends' : 'declined'}`);
    }

    await FriendRequest.create({ requester: req.user._id, recipient: targetId });
    if (target.notificationPrefs?.friendRequests !== false) {
      notify(targetId, {
        type: 'friend_request',
        title: 'New friend request',
        body: `${req.user.username} wants to be your friend`,
        link: '/friends',
      }).catch(() => {});
    }
    res.status(201).json({ message: `Friend request sent to ${target.username}`, status: 'pending' });
  } catch (err) { next(err); }
});

router.post('/requests/:id/accept', async (req, res, next) => {
  try {
    const fr = await FriendRequest.findById(req.params.id);
    if (!fr) throw new HttpError(404, 'Request not found');
    if (String(fr.recipient) !== String(req.user._id)) throw new HttpError(403, 'Not your request');
    if (fr.status !== 'pending') throw new HttpError(409, `Request already ${fr.status}`);

    fr.status = 'accepted';
    await fr.save();
    notify(fr.requester, { type: 'friend_accepted', title: 'Friend request accepted', body: `${req.user.username} accepted your friend request`, link: `/profile/${req.user.username}` }).catch(() => {});
    res.json({ message: 'Friend request accepted' });
  } catch (err) { next(err); }
});

router.post('/requests/:id/decline', async (req, res, next) => {
  try {
    const fr = await FriendRequest.findById(req.params.id);
    if (!fr) throw new HttpError(404, 'Request not found');
    if (String(fr.recipient) !== String(req.user._id)) throw new HttpError(403, 'Not your request');
    fr.status = 'declined';
    await fr.save();
    res.json({ message: 'Request declined' });
  } catch (err) { next(err); }
});

router.delete('/requests/:id', async (req, res, next) => {
  try {
    const fr = await FriendRequest.findById(req.params.id);
    if (!fr) throw new HttpError(404, 'Request not found');
    if (String(fr.requester) !== String(req.user._id)) throw new HttpError(403, 'Not your request');
    if (fr.status !== 'pending') throw new HttpError(409, 'Only pending requests can be cancelled');
    await fr.deleteOne();
    res.json({ message: 'Request cancelled' });
  } catch (err) { next(err); }
});

router.delete('/:userId', async (req, res, next) => {
  try {
    const result = await FriendRequest.deleteMany({
      status: 'accepted',
      $or: [
        { requester: req.user._id, recipient: req.params.userId },
        { requester: req.params.userId, recipient: req.user._id },
      ],
    });
    if (!result.deletedCount) throw new HttpError(404, 'You are not friends with this user');
    res.json({ message: 'Friend removed' });
  } catch (err) { next(err); }
});

router.post('/:userId/block', async (req, res, next) => {
  try {
    await Block.updateOne(
      { blocker: req.user._id, blocked: req.params.userId },
      { blocker: req.user._id, blocked: req.params.userId },
      { upsert: true },
    );
    await FriendRequest.deleteMany({
      $or: [
        { requester: req.user._id, recipient: req.params.userId },
        { requester: req.params.userId, recipient: req.user._id },
      ],
    });
    res.json({ message: 'User blocked' });
  } catch (err) { next(err); }
});

router.post('/:userId/unblock', async (req, res, next) => {
  try {
    await Block.deleteOne({ blocker: req.user._id, blocked: req.params.userId });
    res.json({ message: 'User unblocked' });
  } catch (err) { next(err); }
});

router.get('/blocked', async (req, res, next) => {
  try {
    const blocks = await Block.find({ blocker: req.user._id }).populate('blocked', User.PUBLIC_FIELDS).lean();
    res.json({ blocked: blocks.map((b) => b.blocked).filter(Boolean) });
  } catch (err) { next(err); }
});

export default router;
