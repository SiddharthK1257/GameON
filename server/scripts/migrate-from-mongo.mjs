// One-time MongoDB -> MySQL data migration for GameON.
//
//   node scripts/migrate-from-mongo.mjs
//
// Reads MONGODB_URI (legacy Atlas string) and DB_* from server/.env, streams
// every collection in memory (nothing is written to disk), and inserts into
// MySQL preserving: password hashes (bcrypt pass-through), timestamps,
// embedded ids (cart/library/order items, likes, members, ...) remapped to
// the new MySQL ids, and all foreign-key relationships. Rows whose required
// parent no longer exists are skipped and counted in the summary.
//
// Safety: refuses to run when `users` is non-empty (prevents double-import).
// The MongoDB database is only read, never modified. The `mongodb` driver is
// a devDependency used solely by this script — the app itself is MySQL-only.
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(here, '..', '.env') });
dotenv.config();

const { MongoClient, ObjectId } = await import('mongodb');
const dbmod = await import('../src/config/db.js');
const { connectDB, disconnectDB, query } = dbmod;

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is not set in server/.env — add the legacy Atlas URI to migrate data, or run `npm run seed` (in server/) for a fresh catalog.');
  process.exit(2);
}

const M = (p) => import(`../src/models/${p}.js`);
const [{ User }, { Category }, { Game }, { Coupon }, { Token }, { Cart }, { Wishlist },
  { Favourite }, { Library }, { DiscoveryState }, { Group }, { CommunityPost, Comment },
  { Discussion, DiscussionReply }, { FriendRequest, Block }, { Conversation, Message },
  { Notification }, { Announcement, AnnouncementRead }, { Order }, { Refund }, { Review },
  { GameActivity }, { InstallRecord }, { Report }] = await Promise.all([
  M('user'), M('category'), M('game'), M('coupon'), M('token'), M('cart'), M('wishlist'),
  M('favourite'), M('library'), M('discoveryState'), M('discussion'),
  M('community'), M('discussion'), M('friend'), M('message'), M('notification'),
  M('announcement'), M('order'), M('refund'), M('review'), M('gameActivity'),
  M('installRecord'), M('report'),
]);
// discussion.js exports Group/Discussion/DiscussionReply from one module; the
// destructuring above resolves Group from the 'discussion' import slot.
const discussionMod = await M('discussion');
const GroupModel = discussionMod.Group;
const communityMod = await M('community');

const hex = (v) => (v instanceof ObjectId ? v.toString() : v == null ? null : String(v));
const maps = {}; // collectionName -> Map(oldHex -> newIdString)
const union = new Map();
function remember(coll, oldId, newId) {
  const h = hex(oldId);
  if (!h) return;
  (maps[coll] ||= new Map()).set(h, String(newId));
  union.set(h, String(newId));
}
const remap = (v) => (v == null ? null : union.get(hex(v)) ?? null);
function remapArr(arr) {
  if (!Array.isArray(arr)) return arr;
  return arr.map((x) => (x && typeof x === 'object' && !(x instanceof ObjectId) ? remapEmbedded(x) : remap(x))).filter((x) => x != null);
}
function remapEmbedded(obj) {
  if (!obj || typeof obj !== 'object' || obj instanceof Date || obj instanceof ObjectId) return obj;
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v instanceof ObjectId) out[k] = remap(v);
    else if (Array.isArray(v)) out[k] = remapArr(v);
    else if (v && typeof v === 'object' && !(v instanceof Date)) out[k] = remapEmbedded(v);
    else out[k] = v;
  }
  return out;
}
function clean(doc) {
  const out = {};
  for (const [k, v] of Object.entries(doc)) if (v !== undefined && k !== '_id' && k !== '__v') out[k] = v;
  return out;
}
const ts = (d) => ({ createdAt: d.createdAt, updatedAt: d.updatedAt });

const summary = {};
let skipped = 0;
async function step(name, fn) {
  tally(name);
  await fn();
  console.log(`[migrate] ${name}: inserted=${summary[name].inserted} skipped=${summary[name].skipped}`);
}
function tally(name) { return (summary[name] ||= { inserted: 0, skipped: 0 }); }

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15000 });
await connectDB();
try {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    console.error(`Refusing to migrate: users table already has ${existingUsers} rows. Empty the MySQL database first if you really want to re-import.`);
    process.exit(3);
  }
  await client.connect();
  const mongo = client.db('gameon');
  const all = async (name) => mongo.collection(name).find({}).toArray();

  // users
  await step('users', async () => {
    for (const d of await all('users')) {
      const u = await User.create({ ...clean(d), passwordHash: d.passwordHash, ...ts(d) });
      remember('users', d._id, u._id); tally('users').inserted++;
    }
  });
  // categories
  await step('categories', async () => {
    for (const d of await all('categories')) {
      const c = await Category.create({ ...clean(d), ...ts(d) });
      remember('categories', d._id, c._id); tally('categories').inserted++;
    }
  });
  // games (+ join sync via afterSave)
  await step('games', async () => {
    for (const d of await all('games')) {
      const g = await Game.create({ ...clean(d), ...ts(d) });
      remember('games', d._id, g._id); tally('games').inserted++;
    }
  });
  await step('coupons', async () => {
    for (const d of await all('coupons')) {
      const c = await Coupon.create({ ...clean(d), ...ts(d) });
      remember('coupons', d._id, c._id); tally('coupons').inserted++;
    }
  });
  await step('tokens', async () => {
    for (const d of await all('tokens')) {
      const user = remap(d.user);
      if (!user) { tally('tokens').skipped++; skipped++; continue; }
      const t = await Token.create({ ...clean(d), user, ...ts(d) });
      remember('tokens', d._id, t._id); tally('tokens').inserted++;
    }
  });
  await step('carts', async () => {
    for (const d of await all('carts')) {
      const user = remap(d.user);
      if (!user) { tally('carts').skipped++; skipped++; continue; }
      const c = await Cart.create({ user, items: remapArr(d.items || []), couponCode: d.couponCode ?? null, ...ts(d) });
      remember('carts', d._id, c._id); tally('carts').inserted++;
    }
  });
  await step('wishlists', async () => {
    for (const d of await all('wishlists')) {
      const user = remap(d.user);
      if (!user) { tally('wishlists').skipped++; skipped++; continue; }
      const w = await Wishlist.create({ user, items: remapArr(d.items || []), ...ts(d) });
      remember('wishlists', d._id, w._id); tally('wishlists').inserted++;
    }
  });
  await step('favourites', async () => {
    for (const d of await all('favourites')) {
      const user = remap(d.user);
      if (!user) { tally('favourites').skipped++; skipped++; continue; }
      const f = await Favourite.create({ user, games: remapArr(d.games || []), ...ts(d) });
      remember('favourites', d._id, f._id); tally('favourites').inserted++;
    }
  });
  await step('libraries', async () => {
    for (const d of await all('libraries')) {
      const user = remap(d.user);
      if (!user) { tally('libraries').skipped++; skipped++; continue; }
      const l = await Library.create({ user, entries: remapArr(d.entries || []), ...ts(d) });
      remember('libraries', d._id, l._id); tally('libraries').inserted++;
    }
  });
  await step('discovery_states', async () => {
    for (const d of await all('discoverystates')) {
      const user = remap(d.user);
      if (!user) { tally('discovery_states').skipped++; skipped++; continue; }
      const s = await DiscoveryState.create({
        user, queue: remapArr(d.queue || []), generatedAt: d.generatedAt ?? null,
        seen: remapArr(d.seen || []), interested: remapArr(d.interested || []),
        notInterested: remapArr(d.notInterested || []), ...ts(d),
      });
      remember('discoverystates', d._id, s._id); tally('discovery_states').inserted++;
    }
  });
  // groups first without announcements[] (posts don't exist yet)
  const groupAnnouncements = [];
  await step('groups', async () => {
    for (const d of await all('groups')) {
      const owner = remap(d.owner);
      if (!owner) { tally('groups').skipped++; skipped++; continue; }
      const g = await GroupModel.create({
        name: d.name, slug: d.slug, description: d.description, coverUrl: d.coverUrl,
        game: remap(d.game), owner, admins: remapArr(d.admins || []),
        members: remapArr(d.members || []), announcements: [], ...ts(d),
      });
      remember('groups', d._id, g._id);
      groupAnnouncements.push([g._id, d.announcements || []]);
      tally('groups').inserted++;
    }
  });
  await step('community_posts', async () => {
    for (const d of await all('communityposts')) {
      const author = remap(d.author);
      if (!author) { tally('community_posts').skipped++; skipped++; continue; }
      const p = await communityMod.CommunityPost.create({
        author, body: d.body, images: d.images || [], clips: d.clips || [],
        game: remap(d.game), group: remap(d.group), likes: remapArr(d.likes || []),
        commentCount: d.commentCount || 0, shareCount: d.shareCount || 0,
        reported: !!d.reported, reportCount: d.reportCount || 0, pinned: !!d.pinned, ...ts(d),
      });
      remember('communityposts', d._id, p._id); tally('community_posts').inserted++;
    }
  });
  for (const [gid, anns] of groupAnnouncements) {
    const mapped = remapArr(anns);
    if (mapped.length) await query('UPDATE `groups` SET announcements_json = ? WHERE id = ?', [JSON.stringify(mapped), gid]);
  }
  await step('comments', async () => {
    const pendingParents = [];
    for (const d of await all('comments')) {
      const post = remap(d.post); const author = remap(d.author);
      if (!post || !author) { tally('comments').skipped++; skipped++; continue; }
      const c = await communityMod.Comment.create({
        post, author, parent: null, body: d.body, edited: !!d.edited,
        likes: remapArr(d.likes || []), reported: !!d.reported, ...ts(d),
      });
      remember('comments', d._id, c._id);
      if (d.parent) pendingParents.push([c._id, remap(d.parent)]);
      tally('comments').inserted++;
    }
    for (const [cid, pid] of pendingParents) {
      if (pid) await query('UPDATE comments SET parent_id = ? WHERE id = ?', [pid, cid]);
    }
  });
  await step('discussions', async () => {
    for (const d of await all('discussions')) {
      const game = remap(d.game); const author = remap(d.author);
      if (!game || !author) { tally('discussions').skipped++; skipped++; continue; }
      const x = await discussionMod.Discussion.create({
        game, author, title: d.title, body: d.body, category: d.category,
        upvotes: remapArr(d.upvotes || []), replyCount: d.replyCount || 0,
        pinned: !!d.pinned, locked: !!d.locked, ...ts(d),
      });
      remember('discussions', d._id, x._id); tally('discussions').inserted++;
    }
  });
  await step('discussion_replies', async () => {
    for (const d of await all('discussionreplies')) {
      const discussion = remap(d.discussion); const author = remap(d.author);
      if (!discussion || !author) { tally('discussion_replies').skipped++; skipped++; continue; }
      const r = await discussionMod.DiscussionReply.create({
        discussion, author, body: d.body, upvotes: remapArr(d.upvotes || []), ...ts(d),
      });
      remember('discussionreplies', d._id, r._id); tally('discussion_replies').inserted++;
    }
  });
  await step('friend_requests', async () => {
    for (const d of await all('friendrequests')) {
      const requester = remap(d.requester); const recipient = remap(d.recipient);
      if (!requester || !recipient) { tally('friend_requests').skipped++; skipped++; continue; }
      const f = await FriendRequest.create({ requester, recipient, status: d.status, ...ts(d) });
      remember('friendrequests', d._id, f._id); tally('friend_requests').inserted++;
    }
  });
  await step('blocks', async () => {
    for (const d of await all('blocks')) {
      const blocker = remap(d.blocker); const blocked = remap(d.blocked);
      if (!blocker || !blocked) { tally('blocks').skipped++; skipped++; continue; }
      const b = await Block.create({ blocker, blocked, ...ts(d) });
      remember('blocks', d._id, b._id); tally('blocks').inserted++;
    }
  });
  await step('conversations', async () => {
    for (const d of await all('conversations')) {
      const c = await Conversation.create({
        type: d.type, participants: remapArr(d.participants || []), name: d.name,
        avatarUrl: d.avatarUrl, createdBy: remap(d.createdBy),
        lastMessage: d.lastMessage ? remapEmbedded(d.lastMessage) : null, ...ts(d),
      });
      remember('conversations', d._id, c._id); tally('conversations').inserted++;
    }
  });
  await step('messages', async () => {
    for (const d of await all('messages')) {
      const conversation = remap(d.conversation); const sender = remap(d.sender);
      if (!conversation || !sender) { tally('messages').skipped++; skipped++; continue; }
      const m = await Message.create({
        conversation, sender, body: d.body, imageUrl: d.imageUrl, createdAt: d.createdAt,
      });
      remember('messages', d._id, m._id); tally('messages').inserted++;
    }
  });
  await step('notifications', async () => {
    for (const d of await all('notifications')) {
      const user = remap(d.user);
      if (!user) { tally('notifications').skipped++; skipped++; continue; }
      const n = await Notification.create({
        user, type: d.type, title: d.title, body: d.body, link: d.link,
        read: !!d.read, meta: d.meta || {}, ...ts(d),
      });
      remember('notifications', d._id, n._id); tally('notifications').inserted++;
    }
  });
  await step('announcements', async () => {
    for (const d of await all('announcements')) {
      const a = await Announcement.create({ ...clean(d), createdBy: remap(d.createdBy), ...ts(d) });
      remember('announcements', d._id, a._id); tally('announcements').inserted++;
    }
  });
  await step('announcement_reads', async () => {
    for (const d of await all('announcementreads')) {
      const user = remap(d.user); const announcement = remap(d.announcement);
      if (!user || !announcement) { tally('announcement_reads').skipped++; skipped++; continue; }
      const r = await AnnouncementRead.create({ user, announcement, readAt: d.readAt, ...ts(d) });
      remember('announcementreads', d._id, r._id); tally('announcement_reads').inserted++;
    }
  });
  await step('orders', async () => {
    for (const d of await all('orders')) {
      const user = remap(d.user);
      if (!user) { tally('orders').skipped++; skipped++; continue; }
      const o = await Order.create({
        ...clean(d), user, items: remapArr(d.items || []), ...ts(d),
      });
      remember('orders', d._id, o._id); tally('orders').inserted++;
    }
  });
  await step('refunds', async () => {
    for (const d of await all('refunds')) {
      const order = remap(d.order); const user = remap(d.user);
      if (!order || !user) { tally('refunds').skipped++; skipped++; continue; }
      const r = await Refund.create({
        ...clean(d), order, user, processedBy: remap(d.processedBy), ...ts(d),
      });
      remember('refunds', d._id, r._id); tally('refunds').inserted++;
    }
  });
  await step('reviews', async () => {
    for (const d of await all('reviews')) {
      const game = remap(d.game); const user = remap(d.user);
      if (!game || !user) { tally('reviews').skipped++; skipped++; continue; }
      const r = await Review.create({
        game, user, rating: d.rating, body: d.body, verifiedOwner: !!d.verifiedOwner,
        helpfulCount: d.helpfulCount || 0, helpfulBy: remapArr(d.helpfulBy || []),
        reported: !!d.reported, reportCount: d.reportCount || 0, ...ts(d),
      });
      remember('reviews', d._id, r._id); tally('reviews').inserted++;
    }
  });
  await step('game_activities', async () => {
    for (const d of await all('gameactivities')) {
      const user = remap(d.user); const game = remap(d.game);
      if (!user || !game) { tally('game_activities').skipped++; skipped++; continue; }
      const a = await GameActivity.create({
        user, game, action: d.action, minutes: d.minutes || 0, detail: d.detail || '', ...ts(d),
      });
      remember('gameactivities', d._id, a._id); tally('game_activities').inserted++;
    }
  });
  await step('install_records', async () => {
    for (const d of await all('installrecords')) {
      const user = remap(d.user); const game = remap(d.game);
      if (!user || !game) { tally('install_records').skipped++; skipped++; continue; }
      const r = await InstallRecord.create({
        user, game, status: d.status, installDir: d.installDir,
        installedAt: d.installedAt ?? null, notes: d.notes, ...ts(d),
      });
      remember('installrecords', d._id, r._id); tally('install_records').inserted++;
    }
  });
  await step('reports', async () => {
    const targetColl = { post: 'communityposts', comment: 'comments', review: 'reviews', user: 'users', discussion: 'discussions' };
    for (const d of await all('reports')) {
      const reporter = remap(d.reporter);
      const targetId = maps[targetColl[d.targetType]]?.get(hex(d.targetId));
      if (!reporter || !targetId) { tally('reports').skipped++; skipped++; continue; }
      const r = await Report.create({
        reporter, targetType: d.targetType, targetId, reason: d.reason, details: d.details,
        status: d.status, resolvedBy: remap(d.resolvedBy), resolutionNote: d.resolutionNote, ...ts(d),
      });
      remember('reports', d._id, r._id); tally('reports').inserted++;
    }
  });

  // game_categories backfill (afterSave already synced games; verify count)
  const joins = await query('SELECT COUNT(*) AS c FROM game_categories');
  const checks = [];
  for (const [name, Model] of Object.entries({
    users: User, games: Game, categories: Category, orders: Order, reviews: Review,
    community_posts: communityMod.CommunityPost, notifications: Notification,
  })) {
    checks.push(`${name}=${await Model.countDocuments()}`);
  }
  console.log(`[migrate] game_categories rows=${joins[0].c}`);
  console.log(`[migrate] MySQL counts: ${checks.join(' ')}`);
  console.log(`[migrate] DONE skippedOrphans=${skipped}`);
  console.log(JSON.stringify(summary));
} catch (err) {
  console.error('[migrate] FAILED:', err);
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
  await disconnectDB().catch(() => {});
}
