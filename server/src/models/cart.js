import mongoose from 'mongoose';

// One cart document per user. Items reference games; editions stored inline.
const cartItemSchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
    edition: { type: String, default: 'Standard' },
    priceAtAdd: { type: Number, required: true }, // computed server-side at add time
    addedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const cartSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    items: { type: [cartItemSchema], default: [] },
    couponCode: { type: String, default: null },
  },
  { timestamps: true },
);

const Cart = mongoose.model('Cart', cartSchema);
export default Cart;
export { Cart };
