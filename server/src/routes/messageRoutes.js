import { Router } from 'express';
import { Conversation, Message } from '../models/message.js';
import { User } from '../models/user.js';
import { Block } from '../models/friend.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { emitToConversation, emitToUser, isOnline, notify } from '../services/realtime.js';
import { upload } from '../middleware/upload.js';

const router = Router();
router.use(requireAuth);

async function assertParticipant(conversationId, userId) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) throw new HttpError(404, 'Conversation not found');
  const p = conv.participants.find((x) => String(x.user) === String(userId));
  if (!p) throw new HttpError(403, 'You are not a participant in this conversation');
  return conv;
}

router.get('/conversations', async (req, res, next) => {
  try {
    const convs = await Conversation.find({ 'participants.user': req.user._id })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    const otherIds = convs.flatMap((c) => c.participants.map((p) => p.user).filter((u) => String(u) !== String(req.user._id)));
    const users = await User.find({ _id: { $in: otherIds } }).select(User.PUBLIC_FIELDS).lean();
    const userMap = new Map(users.map((u) => [String(u._id), u]));

    const out = convs.map((c) => {
      const others = c.participants
        .filter((p) => String(p.user) !== String(req.user._id))
        .map((p) => ({ ...userMap.get(String(p.user)), online: isOnline(p.user), lastReadAt: p.lastReadAt }))
        .filter((u) => u._id);
      const me = c.participants.find((p) => String(p.user) === String(req.user._id));
      const unread = 0; // computed client-side from lastReadAt vs message times, or via /unread count
      return {
        id: c._id,
        type: c.type,
        name: c.type === 'group' ? c.name : others[0]?.displayName || others[0]?.username || 'Unknown',
        participants: others,
        lastMessage: c.lastMessage,
        lastReadAt: me?.lastReadAt,
        updatedAt: c.updatedAt,
      };
    });

    res.json({ conversations: out });
  } catch (err) { next(err); }
});

router.post('/conversations', async (req, res, next) => {
  try {
    const { userId, userIds, name } = req.body;
    const targets = (userIds || (userId ? [userId] : [])).map(String);
    if (!targets.length) throw new HttpError(400, 'At least one participant is required');

    const blocks = await Block.find({
      $or: [
        { blocker: req.user._id, blocked: { $in: targets } },
        { blocker: { $in: targets }, blocked: req.user._id },
      ],
    });
    if (blocks.length) throw new HttpError(403, 'You cannot message one of these users');

    if (targets.length === 1 && !name) {
      // direct chat: reuse existing conversation if any
      const existing = await Conversation.findOne({
        type: 'direct',
        participants: { $size: 2, $all: [
          { $elemMatch: { user: req.user._id } },
          { $elemMatch: { user: targets[0] } },
        ] },
      });
      if (existing) return res.json({ conversationId: existing._id, created: false });
    }

    const participants = [{ user: req.user._id, lastReadAt: new Date() }];
    for (const t of [...new Set(targets)]) {
      if (String(t) !== String(req.user._id)) {
        const u = await User.findById(t);
        if (!u) throw new HttpError(404, `User ${t} not found`);
        participants.push({ user: u._id, lastReadAt: new Date() });
      }
    }

    const conv = await Conversation.create({
      type: participants.length > 2 ? 'group' : 'direct',
      participants,
      name: name || '',
      createdBy: req.user._id,
    });

    if (participants.length > 2) {
      for (const p of participants) {
        if (String(p.user) !== String(req.user._id)) {
          notify(p.user, {
            type: 'message',
            title: 'Added to a group chat',
            body: `${req.user.username} added you to "${name || 'a group'}"`,
            link: `/messages?c=${conv._id}`,
          }).catch(() => {});
        }
      }
    }

    res.status(201).json({ conversationId: conv._id, created: true });
  } catch (err) { next(err); }
});

router.get('/conversations/:id', async (req, res, next) => {
  try {
    const conv = await assertParticipant(req.params.id, req.user._id);
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const before = req.query.before ? new Date(String(req.query.before)) : null;
    const filter = { conversation: conv._id, ...(before ? { createdAt: { $lt: before } } : {}) };
    const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    // mark read
    await Conversation.updateOne(
      { _id: conv._id, 'participants.user': req.user._id },
      { $set: { 'participants.$.lastReadAt': new Date() } },
    );
    res.json({
      conversation: {
        id: conv._id,
        type: conv.type,
        name: conv.name,
        participants: conv.participants.map((p) => p.user),
      },
      messages: messages.reverse(),
    });
  } catch (err) { next(err); }
});

router.post('/conversations/:id/messages', async (req, res, next) => {
  try {
    const conv = await assertParticipant(req.params.id, req.user._id);
    const { body } = req.body;
    if (!body && !req.file) throw new HttpError(400, 'Message cannot be empty');

    const msg = await Message.create({
      conversation: conv._id,
      sender: req.user._id,
      body: body ? String(body).slice(0, 4000) : '',
      imageUrl: req.file ? `/uploads/${req.file.filename}` : '',
    });

    conv.lastMessage = { body: msg.body || '[image]', sender: req.user._id, at: msg.createdAt };
    await conv.save();

    emitToConversation(String(conv._id), 'message:new', {
      conversationId: String(conv._id),
      message: { ...msg.toObject(), sender: { id: req.user._id, username: req.user.username, displayName: req.user.displayName, avatarUrl: req.user.avatarUrl } },
    });

    // notify offline participants
    for (const p of conv.participants) {
      const pid = String(p.user);
      if (pid === String(req.user._id)) continue;
      emitToUser(pid, 'message:new', { conversationId: String(conv._id), message: { ...msg.toObject() } });
      if (!isOnline(pid)) {
        const u = await User.findById(p.user).select('notificationPrefs');
        if (u?.notificationPrefs?.messages !== false) {
          notify(p.user, {
            type: 'message',
            title: `New message from ${req.user.username}`,
            body: (msg.body || '[image]').slice(0, 80),
            link: `/messages?c=${conv._id}`,
          }).catch(() => {});
        }
      }
    }

    res.status(201).json({ message: msg });
  } catch (err) { next(err); }
});

router.post('/conversations/:id/messages/image', upload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) throw new HttpError(400, 'No image uploaded');
    const conv = await assertParticipant(req.params.id, req.user._id);
    const msg = await Message.create({
      conversation: conv._id,
      sender: req.user._id,
      body: req.body.caption || '',
      imageUrl: `/uploads/${req.file.filename}`,
    });
    conv.lastMessage = { body: '[image]', sender: req.user._id, at: msg.createdAt };
    await conv.save();
    emitToConversation(String(conv._id), 'message:new', {
      conversationId: String(conv._id),
      message: { ...msg.toObject(), sender: { id: req.user._id, username: req.user.username, avatarUrl: req.user.avatarUrl } },
    });
    res.status(201).json({ message: msg });
  } catch (err) { next(err); }
});

router.post('/conversations/:id/read', async (req, res, next) => {
  try {
    const conv = await assertParticipant(req.params.id, req.user._id);
    await Conversation.updateOne(
      { _id: conv._id, 'participants.user': req.user._id },
      { $set: { 'participants.$.lastReadAt': new Date() } },
    );
    res.json({ message: 'Marked as read' });
  } catch (err) { next(err); }
});

router.post('/conversations/:id/leave', async (req, res, next) => {
  try {
    const conv = await assertParticipant(req.params.id, req.user._id);
    if (conv.type !== 'group') throw new HttpError(400, 'Only group chats can be left');
    conv.participants = conv.participants.filter((p) => String(p.user) !== String(req.user._id));
    await conv.save();
    res.json({ message: 'Left the group' });
  } catch (err) { next(err); }
});

export default router;
