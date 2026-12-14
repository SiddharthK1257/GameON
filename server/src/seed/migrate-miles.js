// In-place migration: replaces the active storefront listing of the previous
// spotlight game with Grand Theft Auto V WITHOUT deleting the document.
//
// Why in-place: orders (order.items[].game), library entries, wishlists,
// favourites and reviews all reference the game's _id. Deleting the doc would
// orphan that purchase history. Instead we update the existing document's
// storefront fields in place and keep the same _id, slug lineage and reviews.
// Historical order line items keep their own title/price snapshots, so past
// receipts still read exactly as they did at purchase time.
//
// Handles all previous lineages: "A Short Hike" → Miles Morales → GTA V.
//
// Also: adds genre artwork `cover` to every category, and backfills
// systems introduced in this release (game.videos / trailerYouTubeId /
// sysRequirements / downloadSizeGb for GTA V).
//
// Safe to run multiple times (idempotent). Run: npm run migrate:miles

import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import GameModule from '../models/game.js';
import CategoryModule from '../models/category.js';
import { GTA_V } from './catalog.js';

const Game = GameModule.default || GameModule;
const Category = CategoryModule.default || CategoryModule;

function slugify(t) {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const GTA_SLUG = slugify(GTA_V.title);
// Any previous occupant of this storefront slot, in title or slug form.
const OLD_SLUGS = ['a-short-hike', 'marvel-s-spider-man-miles-morales'];

async function migrate({ log = console.log } = {}) {
  await connectDB();

  // ---- 1. Category artwork ----
  log('[migrate] updating category artwork…');
  let catUpdated = 0;
  for (const c of CATALOG_CATEGORIES) {
    if (!c.cover) continue;
    const r = await Category.updateOne({ slug: c.slug }, { $set: { cover: c.cover } });
    if (r.matchedCount === 0) {
      // category missing entirely (fresh partial DB) — recreate it
      await Category.create({ ...c });
      catUpdated += 1;
      continue;
    }
    catUpdated += r.modifiedCount;
  }
  log(`  categories with artwork: ${catUpdated}/${CATALOG_CATEGORIES.length}`);

  // ---- 2. Replace the previous listing with GTA V ----
  log('[migrate] replacing previous spotlight listing with Grand Theft Auto V…');

  // Find the existing doc: by title patterns, else by previous slugs.
  let target = await Game.findOne({ title: { $regex: /short hike|miles morales/i } });
  if (!target) target = await Game.findOne({ slug: { $in: OLD_SLUGS } });
  // If a previous run already did the rename, keep that doc.
  if (!target) target = await Game.findOne({ slug: GTA_SLUG });

  const gtaBySlug = await Game.findOne({ slug: GTA_SLUG });
  if (gtaBySlug && (!target || String(gtaBySlug._id) !== String(target._id))) {
    // A separate GTA V doc already exists (e.g. created via admin).
    if (target) {
      // Soft-delist the old doc so the storefront shows only GTA V.
      await Game.updateOne({ _id: target._id }, { $set: { available: false } });
      log(`  soft-delisted "${target.title}" (${target.slug}); keeping history`);
    }
    target = gtaBySlug;
  }

  if (!target) {
    log('  no existing previous-listing / GTA V doc found — inserting new');
    // build the doc inline below via upsert (schema requires `title` up front)
    target = { _id: null };
  }

  const mediaRes = await steamMedia(GTA_V.appid).catch(() => ({ screenshots: [], trailerUrl: '', heroUrl: '' }));
  const shots = (mediaRes.screenshots?.length ? mediaRes.screenshots : GTA_V.screenshots.map((url) => ({ url })));

  const set = {
    title: GTA_V.title,
    slug: GTA_SLUG,
    shortDescription: GTA_V.shortDescription,
    description: GTA_V.description,
    coverUrl: mediaRes.heroUrl || `https://cdn.cloudflare.steamstatic.com/steam/apps/${GTA_V.appid}/header.jpg`,
    bannerUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${GTA_V.appid}/library_hero.jpg`,
    screenshots: shots,
    trailerYouTubeId: GTA_V.videos[0].youtubeId,
    videos: GTA_V.videos,
    sysRequirements: GTA_V.sysRequirements,
    downloadSizeGb: GTA_V.downloadSizeGb,
    developer: GTA_V.developer,
    publisher: GTA_V.publisher,
    releaseDate: new Date(`${GTA_V.year}-04-13`),
    categorySlugs: GTA_V.categories,
    tags: GTA_V.tags,
    price: GTA_V.price,
    discountPercent: GTA_V.discountPercent,
    isFree: false,
    available: true,
    featured: true,
    trending: true,
    source: 'seed',
    platforms: ['windows'],
  };
  // Steam DASH trailer only if we actually got one; YouTube gallery is primary.
  if (mediaRes.trailerUrl) set.trailerUrl = mediaRes.trailerUrl;
  else set.trailerUrl = '';

  // Keep original _id, createdAt, ratings (review history stays attached).
  // Upsert so a fresh DB with no previous listing still gets the game.
  await Game.updateOne(
    target._id ? { _id: target._id } : { slug: GTA_SLUG },
    { $set: set },
    { upsert: true },
  );
  log(`  updated "${target.title || '(new)'}" → "${GTA_V.title}"${target._id ? ` (same _id ${target._id}, history preserved)` : ' (inserted)'}`);

  // Editions: rebuild for the new price point.
  const editions = [
    { name: 'Standard', price: GTA_V.price, discountPercent: GTA_V.discountPercent, perks: ['Base game', 'GTA Online'] },
    { name: 'Premium', price: Math.round(GTA_V.price * 1.35), discountPercent: GTA_V.discountPercent, perks: ['Base game', 'GTA Online', 'Criminal Enterprise starter pack', 'Whale Shark card ($1,000,000)'] },
  ];
  await Game.updateOne({ _id: target._id }, { $set: { editions } });

  log('[migrate] done ✔');
}

// Steam appdetails fetch (mirrors seed.js; cached in the same directory).
import fs from 'fs';
import path from 'path';
import https from 'https';
const CACHE_DIR = path.resolve(process.cwd(), 'seed/.steam-cache');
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
async function steamMedia(appid) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${appid}.json`);
  if (fs.existsSync(cacheFile)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (cached.screenshots?.length) return cached;
    } catch { /* refetch */ }
  }
  try {
    const data = await fetchJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=english&cc=us`);
    const app = data?.[String(appid)]?.data;
    const out = {
      screenshots: (app?.screenshots || []).slice(0, 12).map((s) => ({ url: s.path_full })),
      trailerUrl: app?.movies?.[0]?.dash_h264 || '',
      heroUrl: app?.header_image || '',
    };
    fs.writeFileSync(cacheFile, JSON.stringify(out));
    return out;
  } catch {
    return { screenshots: [], trailerUrl: '', heroUrl: `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg` };
  }
}

// Category covers, imported here to keep one source of truth in catalog.js.
import { CATEGORIES as CATALOG_CATEGORIES } from './catalog.js';

const invokedDirectly = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('migrate-miles.js');
if (invokedDirectly) {
  (async () => {
    try {
      await migrate();
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      console.error('[migrate] failed:', err);
      process.exit(1);
    }
  })();
}

export { migrate as migrateMilesMorales };
