// Seeds the database: categories, games (with real screenshots + trailers
// fetched from the public Steam appdetails endpoint), coupons, demo users,
// and a starting library/reviews/community so the site is alive on first boot.
import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import https from 'https';
import { connectDB, disconnectDB } from '../config/db.js';
import GameModule from '../models/game.js';
import CategoryModule from '../models/category.js';
import UserModule from '../models/user.js';
import CouponModule from '../models/coupon.js';
import LibraryModule from '../models/library.js';
import ReviewModule from '../models/review.js';
import WishlistModule from '../models/wishlist.js';
import FavouriteModule from '../models/favourite.js';
import { CommunityPost, Comment } from '../models/community.js';
import { Group, Discussion } from '../models/discussion.js';
import { Announcement } from '../models/announcement.js';
import { CATEGORIES, GAMES, COUPONS, SEED_USERS, GTA_V } from './catalog.js';

const Game = GameModule.default || GameModule;
const Category = CategoryModule.default || CategoryModule;
const User = UserModule.default || UserModule;
const Coupon = CouponModule.default || CouponModule;
const Library = LibraryModule.default || LibraryModule;
const Review = ReviewModule.default || ReviewModule;
const Wishlist = WishlistModule.default || WishlistModule;
const Favourite = FavouriteModule.default || FavouriteModule;

const CACHE_DIR = path.resolve(process.cwd(), 'seed/.steam-cache');
const STEAM_CDN = 'https://cdn.cloudflare.steamstatic.com/steam/apps';

function slugify(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function fetchJson(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { 'User-Agent': 'GameON/1.0' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => { req.destroy(); reject(new Error('timeout')); });
  });
}

// Fetch real screenshots + trailer from Steam for one appid (cached on disk)
async function steamMedia(appid) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${appid}.json`);
  if (fs.existsSync(cacheFile)) {
    try { return JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { /* refetch */ }
  }
  try {
    const data = await fetchJson(
      `https://store.steampowered.com/api/appdetails?appids=${appid}&l=english&cc=us`,
    );
    const app = data?.[String(appid)]?.data;
    let out = { screenshots: [], trailerUrl: '', heroUrl: '' };
    if (app) {
      out.screenshots = (app.screenshots || []).slice(0, 6).map((s) => ({ url: s.path_full }));
      // Steam now serves trailers as DASH/HLS manifests (direct webm/mp4 files
      // were removed from the API). The client plays these with dash.js.
      const movie = (app.movies || []).find((m) => m.dash_h264 || m.dash_av1)
        || (app.movies || []).find((m) => m.webm?.['480'] || m.mp4?.['480']);
      if (movie) {
        out.trailerUrl = movie.dash_h264 || movie.webm?.['480'] || movie.mp4?.['480'] || '';
      }
      out.heroUrl = app.header_image || '';
    }
    fs.writeFileSync(cacheFile, JSON.stringify(out));
    return out;
  } catch (err) {
    // offline or rate-limited: fall back to Steam CDN artwork only
    console.warn(`  [steam] appid ${appid}: ${err.message} â€” using CDN artwork`);
    const out = {
      screenshots: [],
      trailerUrl: '',
      heroUrl: `${STEAM_CDN}/${appid}/header.jpg`,
    };
    try { fs.writeFileSync(cacheFile, JSON.stringify(out)); } catch { /* ignore */ }
    return out;
  }
}

export async function seedDatabase({ log = console.log } = {}) {
  log('[seed] clearing existing data…');
  await Promise.all([
    Game.deleteMany({}), Category.deleteMany({}), User.deleteMany({}), Coupon.deleteMany({}),
    Library.deleteMany({}), Review.deleteMany({}), Wishlist.deleteMany({}), Favourite.deleteMany({}),
    CommunityPost.deleteMany({}), Comment.deleteMany({}), Group.deleteMany({}), Discussion.deleteMany({}),
    Announcement.deleteMany({}),
  ]);

  log('[seed] categories…');
  await Category.insertMany(CATEGORIES);

  log(`[seed] coupons…`);
  await Coupon.insertMany(COUPONS.map((c) => ({ ...c, active: true })));

  log(`[seed] games (${GAMES.length}) — fetching real screenshots & trailers from Steam…`);
  let withMedia = 0;
  const games = [];
  for (const g of GAMES) {
    const media = g.appid ? await steamMedia(g.appid) : { screenshots: [], trailerUrl: '', heroUrl: '' };
    if (media.trailerUrl || media.screenshots.length) withMedia += 1;

    const isCurated = g.appid === GTA_V.appid;
    // GTA V: prefer the curated verified screenshots (Steam serves the
    // same set, but this keeps the game correct even when Steam is unreachable).
    const shots = isCurated && !media.screenshots.length ? GTA_V.screenshots.map((url) => ({ url })) : media.screenshots;

    games.push({
      slug: slugify(g.title),
      title: g.title,
      shortDescription: g.shortDescription,
      description: g.description || `${g.shortDescription}\n\n${g.title} is available on GameON. ${g.tags.join(', ')} — developed by ${g.developer} and published by ${g.publisher}. Screenshots and trailer courtesy of the game's official media. Purchase grants a GameON library entitlement for the Standard edition.`,
      coverUrl: media.heroUrl || (g.appid ? `${STEAM_CDN}/${g.appid}/header.jpg` : ''),
      bannerUrl: g.appid ? `${STEAM_CDN}/${g.appid}/library_hero.jpg` : '',
      screenshots: shots,
      trailerUrl: media.trailerUrl,
      ...(isCurated ? {
        trailerYouTubeId: GTA_V.videos[0].youtubeId,
        videos: GTA_V.videos,
        sysRequirements: GTA_V.sysRequirements,
        downloadSizeGb: GTA_V.downloadSizeGb,
      } : {}),
      developer: g.developer,
      publisher: g.publisher,
      releaseDate: new Date(`${g.year}-01-01`),
      categorySlugs: g.categories,
      tags: g.tags,
      platforms: ['windows'],
      price: g.price,
      discountPercent: g.discountPercent || 0,
      isFree: !!g.isFree,
      singlePlayer: !g.categories.includes('multiplayer') || true,
      multiplayer: !!g.categories.includes('multiplayer'),
      featured: !!g.featured,
      trending: !!g.trending,
      ownersCount: Math.floor(Math.random() * 2_000_000) + 50_000,
      editions: g.price > 0 ? [
        { name: 'Standard', price: g.price, discountPercent: g.discountPercent || 0, perks: ['Base game'] },
        ...(g.price >= 1500 ? [{
          name: 'Deluxe',
          price: Math.round(g.price * 1.35),
          discountPercent: g.discountPercent || 0,
          perks: ['Base game', 'Digital artbook', 'Original soundtrack', 'Exclusive in-game item'],
        }] : []),
      ] : [{ name: 'Standard', price: 0, discountPercent: 0, perks: ['Free to play'] }],
      source: 'seed',
    });
  }
  const insertedGames = await Game.insertMany(games);
  log(`  games inserted: ${games.length} (with real media: ${withMedia})`);

  log('[seed] users…');
  const admin = await User.create({
    username: 'admin',
    email: process.env.ADMIN_EMAIL || 'admin@gameon.dev',
    passwordHash: process.env.ADMIN_PASSWORD || 'Admin@12345',
    displayName: 'GameON Admin',
    role: 'admin',
    emailVerified: true,
    bio: 'Keeper of the store.',
  });
  const demo = await User.create({
    username: 'demo',
    email: process.env.DEMO_EMAIL || 'demo@gameon.dev',
    passwordHash: process.env.DEMO_PASSWORD || 'Demo@12345',
    displayName: 'Demo Player',
    emailVerified: true,
    bio: 'Just here to try GameON.',
  });
  const others = await User.create(
    SEED_USERS.map((u) => ({
      ...u,
      email: `${u.username}@players.gameon.dev`,
      passwordHash: 'Gameon@12345',
      emailVerified: true,
    })),
  );
  const allUsers = [demo, ...others];

  log('[seed] demo library, reviews, community…');
  const bySlug = new Map(insertedGames.map((g) => [g.slug, g]));
  const pick = (slug) => bySlug.get(slug);

  // Demo user library
  const demoLibGames = ['elden-ring', 'hades', 'stardew-valley', 'counter-strike-2', 'the-witcher-3-wild-hunt', 'hollow-knight']
    .map(pick).filter(Boolean);
  await Library.create({
    user: demo._id,
    entries: demoLibGames.map((g, i) => ({
      game: g._id,
      acquiredVia: g.isFree ? 'free' : 'purchase',
      pricePaid: g.isFree ? 0 : Math.round(g.price * (1 - g.discountPercent / 100)),
      playtimeMinutes: [1240, 860, 430, 95, 210, 15][i] || 0,
      lastPlayedAt: new Date(Date.now() - i * 86400000),
      completion: ['playing', 'completed', 'playing', 'unplayed', 'playing', 'unplayed'][i],
      notes: i === 0 ? 'Beat Margit. Nylon is next?' : '',
      activity: [{ type: 'added' }, { type: 'played', detail: 'Played after work' }],
    })),
  });

  // Community groups
  await Group.create({
    name: 'Souls & Suffering',
    slug: 'souls-and-suffering',
    description: 'For fans of FromSoftware and games that fight back. Boss strategies, build help, git gud tips.',
    owner: others[1]._id,
    admins: [others[1]._id],
    members: [demo._id, others[0]._id, others[1]._id, others[5]._id],
  });
  await Group.create({
    name: 'Cozy Corner',
    slug: 'cozy-corner',
    description: 'Farming sims, crafting, no stress. Share your farm layouts and cozy finds.',
    owner: others[3]._id,
    admins: [others[3]._id],
    members: [others[2]._id, others[3]._id, demo._id],
  });
  await Group.create({
    name: 'FPS Hub India',
    slug: 'fps-hub-india',
    description: 'CS2, Apex, Valorant â€” Indian server squads and clan recruitment.',
    owner: others[4]._id,
    admins: [others[4]._id],
    members: [others[4]._id, others[0]._id],
  });

  // Community posts
  const posts = await CommunityPost.create([
    { author: others[0]._id, body: 'Finally beat the Hollow Knight Radiance after 62 attempts. My hands are shaking. The 112% grind was worth every death.', game: pick('hollow-knight')?._id, likes: [demo._id, others[1]._id, others[2]._id, others[5]._id], commentCount: 0 },
    { author: others[1]._id, body: 'Elden Ring DLC tip: the Scadutree fragments are non-negotiable. Grab every one you see before any boss attempt â€” it is effectively a 30% damage swing.', game: pick('elden-ring')?._id, likes: [demo._id, others[5]._id], commentCount: 0 },
    { author: others[3]._id, body: 'Year 9 of my Stardew farm and I finally shipped every item in the collection. The Junimo barn is fully upgraded. Time to start over in Meadowlands.', game: pick('stardew-valley')?._id, likes: [demo._id, others[2]._id], commentCount: 0 },
    { author: others[4]._id, body: 'CS2 Premier grind: hit 18k this season. Utility usage wins more rounds than aim â€” review your demos, people.', game: pick('counter-strike-2')?._id, likes: [others[0]._id], commentCount: 0 },
    { author: others[2]._id, body: 'The Finals is the most fun I have had in an FPS in years. Total destruction changes every fight. And it is FREE. Go download it.', game: pick('the-finals')?._id, likes: [demo._id, others[4]._id], commentCount: 0 },
  ]);

  await Comment.create([
    { post: posts[0]._id, author: others[5]._id, body: 'Huge congrats. Path of Pain next? ðŸ˜ˆ' },
    { post: posts[0]._id, author: demo._id, body: 'This gives me hope. Attempt 41 and counting.' },
    { post: posts[1]._id, author: demo._id, body: 'This is exactly what I needed to read before re-fighting Messmer tonight.' },
  ]);
  await CommunityPost.updateOne({ _id: posts[0]._id }, { commentCount: 2 });
  await CommunityPost.updateOne({ _id: posts[1]._id }, { commentCount: 1 });

  // Per-game discussions
  const er = pick('elden-ring');
  if (er) {
    await Discussion.create([
      { game: er._id, author: others[1]._id, title: 'Best starting class for a first playthrough?', body: 'Vagabond for melee, Astrologer for magic. But honestly, pick whatever looks fun â€” respeccing exists after beating Rennala.', category: 'question', upvotes: [demo._id, others[5]._id] },
      { game: er._id, author: others[5]._id, title: 'Lore: who is the Gloam-Eyed Queen?', body: 'Collecting the evidence about the god-slaying black flame and its queen. Spoilers for all endings in replies.', category: 'tips', upvotes: [others[1]._id] },
    ]);
  }

  // Reviews (these set the visible rating aggregates)
  const reviewData = [
    { slug: 'elden-ring', user: others[1]._id, rating: 5, body: 'A once-in-a-generation open world. The sense of discovery â€” descending into a catacomb and finding an entire underground civilization â€” is unmatched.' },
    { slug: 'elden-ring', user: demo._id, rating: 5, body: '300 hours and I still find new things. The DLC alone is worth the base game price.' },
    { slug: 'elden-ring', user: others[5]._id, rating: 4, body: 'Masterpiece with caveats: performance drops in certain areas, and some late-game balance gets spicy. Still essential.' },
    { slug: 'hades', user: demo._id, rating: 5, body: 'The rare roguelike where dying feels like progress. Story unfolds beautifully across runs.' },
    { slug: 'hades', user: others[2]._id, rating: 5, body: 'Supergiant did it again. Voice acting, art, combat â€” all top tier.' },
    { slug: 'stardew-valley', user: others[3]._id, rating: 5, body: 'The coziest game ever made, and it keeps getting free updates. ConcernedApe is a legend.' },
    { slug: 'stardew-valley', user: demo._id, rating: 4, body: 'Wonderful, though I wish the late-game had more goals. Easy 200 hours anyway.' },
    { slug: 'counter-strike-2', user: others[4]._id, rating: 4, body: 'CS2 is a great foundation. Matchmaking needs work but the core shooting has never felt better.' },
    { slug: 'the-witcher-3-wild-hunt', user: others[5]._id, rating: 5, body: 'Blood and Wine alone is a full game. Best RPG side quests ever written.' },
    { slug: 'cyberpunk-2077', user: demo._id, rating: 4, body: 'Post-2.0 it is the game it always promised to be. Phantom Liberty is superb.' },
    { slug: 'hollow-knight', user: others[0]._id, rating: 5, body: 'The best metroidvania ever made. Free DLC that rivals full-priced games.' },
    { slug: 'hollow-knight', user: demo._id, rating: 5, body: 'Atmosphere, combat, music â€” a complete package. Attempt 41 on the Radiance and loving it.' },
  ];
  const ReviewModel = Review;
  const gameRatings = {};
  for (const r of reviewData) {
    const g = pick(r.slug);
    if (!g) continue;
    const lib = await Library.findOne({ user: r.user });
    const owned = lib?.entries.some((e) => String(e.game) === String(g._id));
    await ReviewModel.create({
      game: g._id, user: r.user, rating: r.rating, body: r.body, verifiedOwner: !!owned,
    });
    (gameRatings[g._id] ||= []).push(r.rating);
  }
  for (const [gameId, ratings] of Object.entries(gameRatings)) {
    const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    await Game.updateOne(
      { _id: gameId },
      {
        ratingAvg: Math.round(avg * 10) / 10,
        ratingCount: ratings.length,
        positivePercent: Math.round((ratings.filter((r) => r >= 4).length / ratings.length) * 100),
      },
    );
  }

  // Wishlist + favourites for demo user
  await Wishlist.create({
    user: demo._id,
    items: ['baldur-s-gate-3', 'red-dead-redemption-2'].map(pick).filter(Boolean)
      .map((g) => ({ game: g._id, priceAtAdd: Math.round(g.price * (1 - g.discountPercent / 100)) })),
  });
  await Favourite.create({
    user: demo._id,
    games: ['hades', 'stardew-valley'].map(pick).filter(Boolean).map((g) => g._id),
  });

  log('[seed] announcements…');
  await seedAnnouncements(admin._id);

  log('[seed] done ✔');
  log(`  admin login: ${admin.username} / (env ADMIN_PASSWORD)`);
  log(`  demo  login: ${demo.username} / (env DEMO_PASSWORD)`);
}

// Seed official GameON announcements — one important one so the news popup has
// a real payload on first open, plus a small news archive.
export async function seedAnnouncements(adminId) {
  await Announcement.create([
    {
      title: 'GameON Winter Sale is Live!',
      body: 'Hundreds of games are discounted for the winter season — up to 90% off across Action, RPG, Strategy and more. New deals rotate in every week through the holidays. Stack coupon GAMEON500 on orders over ₹2,000 for an extra ₹500 off.',
      badge: 'sale',
      important: true,
      published: true,
      publishedAt: new Date(),
      link: '/store?onSale=1',
      createdBy: adminId,
    },
    {
      title: 'Discovery Queue is here',
      body: 'Tell us what looks interesting and what doesn\'t — GameON learns your taste and builds a personal queue of games you haven\'t seen. Find it on the homepage and on the Discover page.',
      badge: 'feature',
      published: true,
      publishedAt: new Date(Date.now() - 3 * 24 * 3600 * 1000),
      link: '/discover',
      createdBy: adminId,
    },
    {
      title: 'Christmas Gaming Festival',
      body: 'A curated collection of winter-perfect games: co-op survival, cozy sims and story adventures to play through the holidays. Browse the Christmas Sale section on the homepage.',
      badge: 'event',
      published: true,
      publishedAt: new Date(Date.now() - 7 * 24 * 3600 * 1000),
      link: '/store?onSale=1',
      createdBy: adminId,
    },
  ]);
}

// CLI entry: `npm run seed`
if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` ||
    process.argv[1] && process.argv[1].endsWith('seed.js')) {
  (async () => {
    await connectDB();
    await seedDatabase();
    await disconnectDB();
  })().catch((err) => {
    console.error('[seed] failed:', err);
    process.exit(1);
  });
}
