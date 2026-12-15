import { Router } from 'express';
import { CommunityPost, Comment } from '../models/community.js';
import { Group } from '../models/discussion.js';
import { User } from '../models/user.js';
import { Report } from '../models/report.js';
import { requireAuth, optionalAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify, isOnline } from '../services/realtime.js';
import { upload } from '../middleware/upload.js';

const router = Router();

// ---- Feed ----

router.get('/posts', optionalAuth, async (req, res, next) => {
  try {
    const { page = 1, limit = 15, sort = 'new', gameId, groupId } = req.query;
    const lim = Math.min(Number(limit) || 15, 50);
    const filter = { reported: false };
    if (gameId) filter.game = gameId;
    if (groupId) filter.group = groupId;

    let query = CommunityPost.find(filter).populate('author', User.PUBLIC_FIELDS).populate('game', 'slug title coverUrl');
    if (sort === 'popular') query = query.sort({ likes: -1 });
    else if (sort === 'trending') query = query.sort({ commentCount: -1, createdAt: -1 });
    else query = query.sort({ pinned: -1, createdAt: -1 });

    const [posts, total] = await Promise.all([
      query.clone().skip((Number(page) - 1) * lim).limit(lim).lean(),
      CommunityPost.countDocuments(filter),
    ]);

    const withLiked = posts.map((p) => ({
      ...p,
      liked: req.user ? p.likes.some((u) => String(u) === String(req.user._id)) : false,
      likeCount: p.likes.length,
    }));

    res.json({ posts: withLiked, total, page: Number(page), pages: Math.ceil(total / lim) });
  } catch (err) { next(err); }
});

router.post('/posts', requireAuth, upload.array('images', 4), async (req, res, next) => {
  try {
    const { body, gameId, groupId, clipUrls } = req.body;
    if (!body?.trim()) throw new HttpError(400, 'Post cannot be empty');

    const post = await CommunityPost.create({
      author: req.user._id,
      body: body.trim(),
      images: req.files ? req.files.map((f) => `/uploads/${f.filename}`) : [],
      clips: clipUrls ? (Array.isArray(clipUrls) ? clipUrls : [clipUrls]) : [],
      game: gameId || null,
      group: groupId || null,
    });

    if (groupId) await Group.updateOne({ _id: groupId }, { $addToSet: { announcements: post._id } });

    const populated = await CommunityPost.findById(post._id).populate('author', User.PUBLIC_FIELDS).lean();
    res.status(201).json({ post: { ...populated, likeCount: 0, liked: false } });
  } catch (err) { next(err); }
});

router.delete('/posts/:id', requireAuth, async (req, res, next) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) throw new HttpError(404, 'Post not found');
    if (String(post.author) !== String(req.user._id) && req.user.role !== 'admin')
      throw new HttpError(403, 'You can only delete your own posts');
    await Comment.deleteMany({ post: post._id });
    await post.deleteOne();
    res.json({ message: 'Post deleted' });
  } catch (err) { next(err); }
});

router.post('/posts/:id/like', requireAuth, async (req, res, next) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) throw new HttpError(404, 'Post not found');
    const uid = req.user._id;
    const idx = post.likes.findIndex((u) => String(u) === String(uid));
    let liked;
    if (idx >= 0) { post.likes.splice(idx, 1); liked = false; }
    else {
      post.likes.push(uid);
      liked = true;
      if (String(post.author) !== String(uid)) {
        notify(post.author, {
          type: 'like',
          title: 'New like on your post',
          body: `${req.user.username} liked your post`,
          link: '/community',
        }).catch(() => {});
      }
    }
    await post.save();
    res.json({ likeCount: post.likes.length, liked });
  } catch (err) { next(err); }
});

router.post('/posts/:id/share', requireAuth, async (req, res, next) => {
  try {
    const post = await CommunityPost.findByIdAndUpdate(
      req.params.id,
      { $inc: { shareCount: 1 } },
      { new: true },
    );
    if (!post) throw new HttpError(404, 'Post not found');
    res.json({ shareCount: post.shareCount });
  } catch (err) { next(err); }
});

// ---- Comments ----

router.get('/posts/:id/comments', async (req, res, next) => {
  try {
    const comments = await Comment.find({ post: req.params.id })
      .sort({ createdAt: 1 })
      .populate('author', User.PUBLIC_FIELDS)
      .lean();
    res.json({ comments });
  } catch (err) { next(err); }
});

router.post('/posts/:id/comments', requireAuth, async (req, res, next) => {
  try {
    const post = await CommunityPost.findById(req.params.id);
    if (!post) throw new HttpError(404, 'Post not found');
    const { body, parent } = req.body;
    if (!body?.trim()) throw new HttpError(400, 'Comment cannot be empty');

    const comment = await Comment.create({
      post: post._id,
      author: req.user._id,
      parent: parent || null,
      body: body.trim(),
    });
    post.commentCount += 1;
    await post.save();

    // notify post author or parent-comment author
    if (parent) {
      const parentComment = await Comment.findById(parent);
      if (parentComment && String(parentComment.author) !== String(req.user._id)) {
        notify(parentComment.author, {
          type: 'reply',
          title: 'New reply to your comment',
          body: `${req.user.username}: ${body.trim().slice(0, 60)}`,
          link: '/community',
        }).catch(() => {});
      }
    } else if (String(post.author) !== String(req.user._id)) {
      notify(post.author, {
        type: 'comment',
        title: 'New comment on your post',
        body: `${req.user.username}: ${body.trim().slice(0, 60)}`,
        link: '/community',
      }).catch(() => {});
    }

    const populated = await Comment.findById(comment._id).populate('author', User.PUBLIC_FIELDS).lean();
    res.status(201).json({ comment: populated });
  } catch (err) { next(err); }
});

router.post('/comments/:id/like', requireAuth, async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) throw new HttpError(404, 'Comment not found');
    const uid = req.user._id;
    const idx = comment.likes.findIndex((u) => String(u) === String(uid));
    let liked;
    if (idx >= 0) { comment.likes.splice(idx, 1); liked = false; }
    else {
      comment.likes.push(uid);
      liked = true;
      if (String(comment.author) !== String(uid)) {
        notify(comment.author, {
          type: 'like',
          title: 'New like on your comment',
          body: `${req.user.username} liked your comment`,
          link: '/community',
        }).catch(() => {});
      }
    }
    await comment.save();
    res.json({ likeCount: comment.likes.length, liked });
  } catch (err) { next(err); }
});

// Edit own comment
router.put('/comments/:id', requireAuth, async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) throw new HttpError(404, 'Comment not found');
    if (String(comment.author) !== String(req.user._id) && req.user.role !== 'admin')
      throw new HttpError(403, 'You can only edit your own comments');
    const { body } = req.body;
    if (!body?.trim()) throw new HttpError(400, 'Comment cannot be empty');
    comment.body = body.trim();
    comment.edited = true;
    await comment.save();
    const populated = await Comment.findById(comment._id).populate('author', User.PUBLIC_FIELDS).lean();
    res.json({ comment: populated });
  } catch (err) { next(err); }
});

// Delete own comment (admins may delete any) — keeps the post counter honest
router.delete('/comments/:id', requireAuth, async (req, res, next) => {
  try {
    const comment = await Comment.findById(req.params.id);
    if (!comment) throw new HttpError(404, 'Comment not found');
    if (String(comment.author) !== String(req.user._id) && req.user.role !== 'admin')
      throw new HttpError(403, 'You can only delete your own comments');

    await Comment.deleteMany({ parent: comment._id }); // remove nested replies too
    await comment.deleteOne();

    await CommunityPost.updateOne({ _id: comment.post }, { $inc: { commentCount: -1 } });
    res.json({ message: 'Comment deleted' });
  } catch (err) { next(err); }
});

// ---- Groups ----

router.get('/groups', async (_req, res, next) => {
  try {
    const groups = await Group.find()
      .sort({ createdAt: -1 })
      .populate('owner', User.PUBLIC_FIELDS)
      .populate('game', 'slug title coverUrl')
      .lean();
    res.json({ groups: groups.map((g) => ({ ...g, memberCount: g.members.length })) });
  } catch (err) { next(err); }
});

// Accepts JSON (legacy) or multipart with an optional `cover` image.
router.post('/groups', requireAuth, upload.single('cover'), async (req, res, next) => {
  try {
    const { name, description, game, coverUrl } = req.body;
    if (!name?.trim()) throw new HttpError(400, 'Group name is required');
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const exists = await Group.findOne({ slug });
    if (exists) throw new HttpError(409, 'A group with this name already exists');

    const group = await Group.create({
      name: name.trim(),
      slug,
      description,
      coverUrl: req.file ? `/uploads/${req.file.filename}` : (coverUrl || ''),
      game: game || null,
      owner: req.user._id,
      admins: [req.user._id],
      members: [req.user._id],
    });
    res.status(201).json({ group });
  } catch (err) { next(err); }
});

router.get('/groups/:slug', async (req, res, next) => {
  try {
    const group = await Group.findOne({ slug: req.params.slug })
      .populate('owner', User.PUBLIC_FIELDS)
      .populate('admins', User.PUBLIC_FIELDS)
      .populate('members', User.PUBLIC_FIELDS)
      .populate('game', 'slug title coverUrl')
      .lean();
    if (!group) throw new HttpError(404, 'Group not found');
    res.json({ group: { ...group, memberCount: group.members.length } });
  } catch (err) { next(err); }
});

router.post('/groups/:slug/join', requireAuth, async (req, res, next) => {
  try {
    const group = await Group.findOne({ slug: req.params.slug });
    if (!group) throw new HttpError(404, 'Group not found');
    if (group.members.some((m) => String(m) === String(req.user._id)))
      throw new HttpError(409, 'Already a member');
    group.members.push(req.user._id);
    await group.save();
    res.json({ message: `Joined ${group.name}`, memberCount: group.members.length });
  } catch (err) { next(err); }
});

router.post('/groups/:slug/leave', requireAuth, async (req, res, next) => {
  try {
    const group = await Group.findOne({ slug: req.params.slug });
    if (!group) throw new HttpError(404, 'Group not found');
    if (String(group.owner) === String(req.user._id))
      throw new HttpError(400, 'The group owner cannot leave — delete the group instead');
    group.members = group.members.filter((m) => String(m) !== String(req.user._id));
    group.admins = group.admins.filter((m) => String(m) !== String(req.user._id));
    await group.save();
    res.json({ message: `Left ${group.name}` });
  } catch (err) { next(err); }
});

router.delete('/groups/:slug', requireAuth, async (req, res, next) => {
  try {
    const group = await Group.findOne({ slug: req.params.slug });
    if (!group) throw new HttpError(404, 'Group not found');
    if (String(group.owner) !== String(req.user._id) && req.user.role !== 'admin')
      throw new HttpError(403, 'Only the group owner can delete it');
    await CommunityPost.updateMany({ group: group._id }, { $unset: { group: '' } });
    await group.deleteOne();
    res.json({ message: 'Group deleted' });
  } catch (err) { next(err); }
});

// ---- Reports (posts, comments, reviews, users, discussions) ----

router.post('/reports', requireAuth, async (req, res, next) => {
  try {
    const { targetType, targetId, reason, details } = req.body;
    if (!['post', 'comment', 'review', 'user', 'discussion'].includes(targetType))
      throw new HttpError(400, 'Invalid report target');
    if (!['spam', 'harassment', 'inappropriate', 'cheating', 'other'].includes(reason))
      throw new HttpError(400, 'Invalid report reason');

    const dup = await Report.findOne({ reporter: req.user._id, targetType, targetId });
    if (dup) throw new HttpError(409, 'You have already reported this');

    await Report.create({ reporter: req.user._id, targetType, targetId, reason, details });

    // flag the target for moderation visibility
    const Model = { post: CommunityPost, comment: Comment, review: (await import('../models/review.js')).Review }[targetType];
    if (Model) await Model.updateOne({ _id: targetId }, { $set: { reported: true }, $inc: { reportCount: 1 } });

    res.status(201).json({ message: 'Report submitted — our moderators will review it' });
  } catch (err) { next(err); }
});

// Active players (community discovery)
router.get('/active-players', async (_req, res, next) => {
  try {
    const users = await User.find({ banned: false })
      .sort({ lastActiveAt: -1 })
      .limit(12)
      .select(User.PUBLIC_FIELDS)
      .lean();
    res.json({ users: users.map((u) => ({ ...u, online: isOnline(u._id) })) });
  } catch (err) { next(err); }
});

export default router;
