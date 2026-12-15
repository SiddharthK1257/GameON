import mongoose from 'mongoose';

const activitySchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true, index: true },
    action: {
      type: String,
      enum: ['launched', 'played', 'purchased', 'added', 'completed', 'note', 'claimed', 'viewed'],
      required: true,
    },
    minutes: { type: Number, default: 0 },
    detail: { type: String, default: '' },
  },
  { timestamps: true },
);

activitySchema.index({ user: 1, createdAt: -1 });

const GameActivity = mongoose.model('GameActivity', activitySchema);
export default GameActivity;
export { GameActivity };
