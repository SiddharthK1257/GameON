import mongoose from 'mongoose';

const screenshotSchema = new mongoose.Schema(
  { url: { type: String, required: true }, caption: { type: String, default: '' } },
  { _id: false },
);

const editionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true }, // Standard / Deluxe / Ultimate
    price: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, min: 0, max: 95, default: 0 },
    perks: [String],
  },
  { _id: false },
);

const dlcSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    price: { type: Number, min: 0, default: 0 },
    discountPercent: { type: Number, min: 0, max: 95, default: 0 },
    coverUrl: String,
  },
  { _id: false },
);

const sysreqSchema = new mongoose.Schema(
  {
    os: String, processor: String, memory: String, graphics: String, storage: String,
  },
  { _id: false },
);

// One entry in a game's official video gallery (publisher/developer channel).
const videoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    youtubeId: { type: String, required: true },
    // 'trailer' | 'gameplay' | 'features' | 'teaser'
    kind: { type: String, default: 'trailer' },
    channel: { type: String, default: '' },
    thumbnail: { type: String, default: '' },
  },
  { _id: false },
);

const gameSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true }, // text-indexed via the compound text index below
    description: { type: String, default: '' },
    shortDescription: { type: String, default: '' },
    coverUrl: { type: String, default: '' },
    bannerUrl: { type: String, default: '' },
    screenshots: [screenshotSchema],
    trailerUrl: { type: String, default: '' },

    developer: { type: String, index: true, default: '' },
    publisher: { type: String, index: true, default: '' },
    releaseDate: { type: Date, index: true },
    categories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category', index: true }],
    categorySlugs: [String], // denormalized for fast filtering
    tags: [String],
    platforms: [{ type: String, enum: ['windows', 'mac', 'linux'] }],

    price: { type: Number, min: 0, default: 0 }, // base price in INR
    discountPercent: { type: Number, min: 0, max: 95, default: 0 },
    isFree: { type: Boolean, default: false },
    editions: [editionSchema],
    dlc: [dlcSchema],
    available: { type: Boolean, default: true },

    singlePlayer: { type: Boolean, default: true },
    multiplayer: { type: Boolean, default: false },

    // Aggregates (kept in sync by review service)
    ratingAvg: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, default: 0 },
    positivePercent: { type: Number, min: 0, max: 100, default: 0 },
    ownersCount: { type: Number, default: 0 },

    // RawG / external metadata
    externalId: { type: String, index: true, sparse: true },
    source: { type: String, enum: ['seed', 'rawg'], default: 'seed' },

    sysRequirements: { min: sysreqSchema, rec: sysreqSchema },

    // Verified package size in GB. Null = unknown — the UI shows "size not
    // published" rather than an invented number. Admins set this from
    // publisher system-requirements pages.
    downloadSizeGb: { type: Number, min: 0, default: null },
    // Official publisher trailer (YouTube) when a direct webm is unavailable.
    trailerYouTubeId: { type: String, default: '' },
    // Curated official video gallery (YouTube embeds from publisher channels).
    videos: [videoSchema],

    featured: { type: Boolean, default: false }, // hero rotation
    trending: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

gameSchema.virtual('finalPrice').get(function () {
  if (this.isFree) return 0;
  const p = Math.round(this.price * (1 - this.discountPercent / 100));
  return Math.max(0, p);
});

gameSchema.virtual('onSale').get(function () {
  return !this.isFree && this.discountPercent > 0;
});

gameSchema.index({ title: 'text', shortDescription: 'text', developer: 'text', publisher: 'text' });
gameSchema.index({ price: 1 });
gameSchema.index({ ratingAvg: -1, ratingCount: -1 });
gameSchema.index({ releaseDate: -1 });
gameSchema.index({ ownersCount: -1 });

const Game = mongoose.model('Game', gameSchema);
export default Game;
export { Game };
