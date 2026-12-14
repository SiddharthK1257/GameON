import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true },
    title: { type: String, required: true }, // snapshot
    edition: { type: String, default: 'Standard' },
    unitPrice: { type: Number, required: true }, // final unit price at purchase time
    discountPercent: { type: Number, default: 0 },
    originalPrice: { type: Number, default: 0 },
  },
  { _id: false },
);

const paymentSchema = new mongoose.Schema(
  {
    method: { type: String, enum: ['card', 'upi', 'netbanking', 'wallet', 'demo'], default: 'demo' },
    transactionId: { type: String, index: true },
    gateway: { type: String, default: 'gameon-demo' },
    status: { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
    verified: { type: Boolean, default: false },
    failureReason: { type: String, default: '' },
    raw: mongoose.Schema.Types.Mixed, // gateway response snapshot
  },
  { _id: false },
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    couponCode: { type: String, default: null },
    couponDiscount: { type: Number, default: 0 },
    billing: {
      fullName: String,
      email: String,
      country: String,
      state: String,
      city: String,
      address: String,
      pincode: String,
    },
    payment: { type: paymentSchema, default: () => ({}) },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed', 'refunded', 'cancelled'],
      default: 'pending',
      index: true,
    },
    invoiceNumber: { type: String, default: null },
  },
  { timestamps: true },
);

const Order = mongoose.model('Order', orderSchema);
export default Order;
export { Order };
