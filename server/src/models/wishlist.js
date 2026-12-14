import mongoose from 'mongoose';

const wishlistItemSchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
    priceAtAdd: { type: Number, default: 0 }, // final price when added, for drop detection
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const wishlistSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    items: { type: [wishlistItemSchema], default: [] },
  },
  { timestamps: true },
);

const Wishlist = mongoose.model('Wishlist', wishlistSchema);
export default Wishlist;
export { Wishlist };
