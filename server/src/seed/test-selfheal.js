// One-off verification of the fixed self-heal aggregation in categoryRoutes.js.
// Builds a tiny games collection where each game has a categorySlugs ARRAY and
// runs the exact pipeline from the route, asserting per-slug group keys.
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

const mem = await MongoMemoryServer.create();
await mongoose.connect(mem.getUri('test'));

const Game = mongoose.model('Game', new mongoose.Schema({
  title: String,
  categorySlugs: [String],
  bannerUrl: String,
  coverUrl: String,
  ratingAvg: Number,
  ownersCount: Number,
}, { strict: false }));

await Game.create([
  { title: 'GTA V', categorySlugs: ['action', 'adventure', 'open-world', 'multiplayer'], bannerUrl: 'banner-gta', ratingAvg: 5, ownersCount: 900 },
  { title: 'Elden Ring', categorySlugs: ['rpg', 'action', 'open-world'], bannerUrl: 'banner-elden', ratingAvg: 4.9, ownersCount: 800 },
  { title: 'PUBG', categorySlugs: ['battle-royale', 'fps', 'multiplayer'], bannerUrl: 'banner-pubg', ratingAvg: 4.5, ownersCount: 700 },
]);

// Categories that have NO cover yet (simulating a pre-covers database)
const noCover = [
  { slug: 'action' }, { slug: 'rpg' }, { slug: 'open-world' }, { slug: 'multiplayer' },
  { slug: 'battle-royale' }, { slug: 'fps' },
];

// === exact pipeline from categoryRoutes.js (fixed) ===
const tops = await Game.aggregate([
  { $match: { categorySlugs: { $in: noCover.map((c) => c.slug) } } },
  { $unwind: '$categorySlugs' },
  { $match: { categorySlugs: { $in: noCover.map((c) => c.slug) } } },
  { $sort: { ratingAvg: -1, ownersCount: -1 } },
  { $group: { _id: '$categorySlugs', media: { $push: { banner: '$bannerUrl', cover: '$coverUrl' } } } },
]);
const derived = Object.fromEntries(tops.map((t) => [t._id, t.media?.[0]?.banner || t.media?.[0]?.cover || '']));

let pass = true;
for (const c of noCover) {
  const got = derived[c.slug];
  console.log(`${c.slug.padEnd(15)} => ${got || '(MISSING)'}`);
  if (!got) pass = false;
}
console.log(pass ? '\nSELF-HEAL FIXED ✔ every slug got a banner' : '\nSELF-HEAL STILL BROKEN ✘');

await mongoose.disconnect();
await mem.stop();
process.exit(pass ? 0 : 1);
