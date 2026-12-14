import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    type: String, // played | note | status | added
    detail: String,
  },
  { _id: false },
);

const libraryEntrySchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
    acquiredVia: { type: String, enum: ['purchase', 'free', 'refund-reversal', 'gift'], default: 'purchase' },
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
    pricePaid: { type: Number, default: 0 },
    playtimeMinutes: { type: Number, default: 0 },
    lastPlayedAt: { type: Date, default: null },
    completion: { type: String, enum: ['unplayed', 'playing', 'completed', 'abandoned'], default: 'unplayed' },
    notes: { type: String, default: '', maxlength: 2000 },
    favourite: { type: Boolean, default: false },
    activity: { type: [activitySchema], default: [] },
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const librarySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    entries: { type: [libraryEntrySchema], default: [] },
  },
  { timestamps: true },
);

const Library = mongoose.model('Library', librarySchema);
export default Library;
export { Library };
