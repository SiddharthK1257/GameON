import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    type: { type: String, enum: ['percent', 'flat'], required: true },
    value: { type: Number, required: true, min: 0 }, // percent (0-100) or flat INR amount
    minSubtotal: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: 0 }, // cap for percent coupons; 0 = no cap
    active: { type: Boolean, default: true },
    expiresAt: { type: Date, default: null },
    usedCount: { type: Number, default: 0 },
    description: { type: String, default: '' },
  },
  { timestamps: true },
);

couponSchema.methods.isValid = function (subtotal) {
  if (!this.active) return { ok: false, reason: 'This coupon is no longer active' };
  if (this.expiresAt && this.expiresAt < new Date()) return { ok: false, reason: 'This coupon has expired' };
  if (subtotal < this.minSubtotal)
    return { ok: false, reason: `Minimum order ₹${this.minSubtotal} required for this coupon` };
  return { ok: true };
};

const Coupon = mongoose.model('Coupon', couponSchema);
export default Coupon;
export { Coupon };
