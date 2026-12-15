import { defineModel } from '../db/model.js';

const Coupon = defineModel({
  name: 'Coupon',
  table: 'coupons',
  fields: {
    code: { col: 'code', type: 'string', transform: 'upper', trim: true },
    type: { col: 'type', type: 'string' },
    value: { col: 'value', type: 'float', default: 0 },
    minSubtotal: { col: 'min_subtotal', type: 'float', default: 0 },
    maxDiscount: { col: 'max_discount', type: 'float', default: 0 },
    active: { col: 'active', type: 'bool', default: true },
    expiresAt: { col: 'expires_at', type: 'date', default: null },
    usedCount: { col: 'used_count', type: 'int', default: 0 },
    description: { col: 'description', type: 'string', default: '' },
  },
  methods: {
    isValid(doc, subtotal) {
      if (!doc.active) return { ok: false, reason: 'This coupon is no longer active' };
      if (doc.expiresAt && new Date(doc.expiresAt) < new Date()) return { ok: false, reason: 'This coupon has expired' };
      if (subtotal < doc.minSubtotal)
        return { ok: false, reason: `Minimum order ₹${doc.minSubtotal} required for this coupon` };
      return { ok: true };
    },
  },
});

export default Coupon;
export { Coupon };
