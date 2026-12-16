import { defineModel } from '../db/model.js';
import { query } from '../config/db.js';

// Sync the game_categories join table from categorySlugs so the normalized
// relationship is queryable in SQL (the JSON slug list stays the API shape).
async function syncGameCategories(doc) {
  if (!doc._id || !Array.isArray(doc.categorySlugs)) return;
  await query('DELETE FROM game_categories WHERE game_id = ?', [doc._id]);
  if (!doc.categorySlugs.length) return;
  const cats = await query(
    `SELECT id, slug FROM categories WHERE slug IN (${doc.categorySlugs.map(() => '?').join(',')})`,
    doc.categorySlugs,
  );
  for (const c of cats) {
    await query('INSERT OR IGNORE INTO game_categories (game_id, category_id) VALUES (?, ?)', [doc._id, c.id]);
  }
}

async function attachCategoryIds(docs) {
  if (!docs.length) return docs;
  const ids = docs.map((d) => d._id);
  const rows = await query(
    `SELECT game_id, category_id FROM game_categories WHERE game_id IN (${ids.map(() => '?').join(',')}) ORDER BY game_id, category_id`,
    ids,
  );
  const byGame = new Map(ids.map((id) => [id, []]));
  for (const r of rows) byGame.get(String(r.game_id))?.push(String(r.category_id));
  for (const d of docs) d.categories = byGame.get(String(d._id)) || [];
  return docs;
}

const Game = defineModel({
  name: 'Game',
  table: 'games',
  fields: {
    slug: { col: 'slug', type: 'string' },
    title: { col: 'title', type: 'string' },
    description: { col: 'description', type: 'string', default: '' },
    shortDescription: { col: 'short_description', type: 'string', default: '' },
    coverUrl: { col: 'cover_url', type: 'string', default: '' },
    bannerUrl: { col: 'banner_url', type: 'string', default: '' },
    screenshots: { col: 'screenshots_json', type: 'json', jsonArray: true, default: [] },
    trailerUrl: { col: 'trailer_url', type: 'string', default: '' },
    developer: { col: 'developer', type: 'string', default: '' },
    publisher: { col: 'publisher', type: 'string', default: '' },
    releaseDate: { col: 'release_date', type: 'date' },
    categorySlugs: { col: 'category_slugs_json', type: 'json', jsonArray: true, default: [] },
    tags: { col: 'tags_json', type: 'json', jsonArray: true, default: [] },
    platforms: { col: 'platforms_json', type: 'json', jsonArray: true, default: [] },
    price: { col: 'price', type: 'int', default: 0 },
    discountPercent: { col: 'discount_percent', type: 'int', default: 0 },
    isFree: { col: 'is_free', type: 'bool', default: false },
    editions: { col: 'editions_json', type: 'json', jsonArray: true, default: [] },
    dlc: { col: 'dlc_json', type: 'json', jsonArray: true, default: [] },
    available: { col: 'available', type: 'bool', default: true },
    singlePlayer: { col: 'single_player', type: 'bool', default: true },
    multiplayer: { col: 'multiplayer', type: 'bool', default: false },
    ratingAvg: { col: 'rating_avg', type: 'float', default: 0 },
    ratingCount: { col: 'rating_count', type: 'int', default: 0 },
    positivePercent: { col: 'positive_percent', type: 'int', default: 0 },
    ownersCount: { col: 'owners_count', type: 'int', default: 0 },
    externalId: { col: 'external_id', type: 'string', default: null },
    source: { col: 'source', type: 'string', default: 'seed' },
    sysRequirements: { col: 'sys_requirements_json', type: 'json', default: null },
    downloadSizeGb: { col: 'download_size_gb', type: 'float', default: null },
    trailerYouTubeId: { col: 'trailer_youtube_id', type: 'string', default: '' },
    videos: { col: 'videos_json', type: 'json', jsonArray: true, default: [] },
    featured: { col: 'featured', type: 'bool', default: false },
    trending: { col: 'trending', type: 'bool', default: false },
  },
  virtuals: {
    finalPrice(doc) {
      if (doc.price === undefined || doc.price === null) return undefined;
      if (doc.isFree) return 0;
      return Math.max(0, Math.round(doc.price * (1 - (doc.discountPercent || 0) / 100)));
    },
    onSale(doc) {
      return !doc.isFree && (doc.discountPercent || 0) > 0;
    },
  },
  afterLoad: attachCategoryIds,
  afterSave: async (doc) => { await syncGameCategories(doc); },
  extraStatics: {
    // Replaces Game.aggregate([{$match:{available:true}},{$group:{_id:null,min,max}}])
    async priceRange() {
      const rows = await query('SELECT MIN(price) AS min, MAX(price) AS max FROM games WHERE available = 1');
      return rows[0];
    },
    // Replaces the categoryRoutes $unwind/$group count aggregation.
    async categoryGameCounts() {
      const rows = await query(
        `SELECT c.slug AS _id, COUNT(gc.game_id) AS count
           FROM categories c LEFT JOIN game_categories gc ON gc.category_id = c.id
          GROUP BY c.slug`,
      );
      return rows.map((r) => ({ _id: r._id, count: Number(r.count) }));
    },
    // Replaces the categoryRoutes self-heal $group/$push aggregation:
    // top-rated game's banner/cover per requested slug.
    async topMediaBySlugs(slugs) {
      if (!slugs?.length) return [];
      const rows = await query(
        `SELECT g.category_slugs_json, g.banner_url, g.cover_url
           FROM games g
           JOIN game_categories gc ON gc.game_id = g.id
           JOIN categories c ON c.id = gc.category_id AND c.slug IN (${slugs.map(() => '?').join(',')})
          ORDER BY g.rating_avg DESC, g.owners_count DESC`,
        slugs,
      );
      const out = new Map();
      for (const r of rows) {
        let parsed = [];
        try { parsed = typeof r.category_slugs_json === 'string' ? JSON.parse(r.category_slugs_json) : (r.category_slugs_json || []); } catch { parsed = []; }
        for (const slug of parsed) {
          if (slugs.includes(slug) && !out.has(slug)) out.set(slug, [{ banner: r.banner_url || '', cover: r.cover_url || '' }]);
        }
      }
      return [...out.entries()].map(([_id, media]) => ({ _id, media }));
    },
  },
});

export default Game;
export { Game };
