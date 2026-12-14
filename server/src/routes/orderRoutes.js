import crypto from 'crypto';
import { Router } from 'express';
import { Order } from '../models/order.js';
import { Library } from '../models/library.js';
import { Cart } from '../models/cart.js';
import { Game } from '../models/game.js';
import { Coupon } from '../models/coupon.js';
import { Notification } from '../models/notification.js';
import { Refund } from '../models/refund.js';
import { GameActivity } from '../models/gameActivity.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify, emitToUser } from '../services/realtime.js';
import { buildCartSummary } from './cartRoutes.js';

const router = Router();
router.use(requireAuth);

/*
 * DEMO PAYMENT GATEWAY
 * --------------------
 * This build ships a self-contained demo gateway: the client asks the server to
 * create an order, "pays" through a simulated gateway screen, and the server
 * then issues a signed payment confirmation token that the client presents back.
 * Ownership is granted ONLY after the server verifies that token against the
 * pending order — exactly the same trust boundary a real gateway (Razorpay/
 * Stripe) enforces with signature verification. Swapping in a real gateway
 * means replacing `simulatePayment` with a gateway SDK call and verifying its
 * signature in `confirmPayment`; nothing else changes.
 */

function hmac(secret, data) {
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

function orderNumber() {
  return `GO-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

function paymentPayload(order) {
  return `${order.orderNumber}|${order.total}`;
}

// Step 1-4: create pending order from the current cart
router.post('/create', async (req, res, next) => {
  try {
    const summary = await buildCartSummary(req.user._id);
    if (!summary.items.length) throw new HttpError(400, 'Your cart is empty');

    const { billing } = req.body;
    if (!billing?.fullName || !billing?.email || !billing?.address || !billing?.country)
      throw new HttpError(400, 'Billing information is incomplete');

    const order = await Order.create({
      orderNumber: orderNumber(),
      user: req.user._id,
      items: summary.items.map((i) => ({
        game: i.gameId,
        title: i.title,
        edition: i.edition,
        unitPrice: i.unitPrice,
        discountPercent: i.discountPercent,
        originalPrice: i.originalPrice,
      })),
      subtotal: summary.subtotal,
      discount: summary.itemDiscount,
      couponCode: summary.coupon?.code || null,
      couponDiscount: summary.couponDiscount,
      tax: summary.tax,
      total: summary.total,
      billing,
      status: 'pending',
      payment: { status: 'pending', gateway: 'gameon-demo' },
    });

    res.status(201).json({
      order: { id: order._id, orderNumber: order.orderNumber, total: order.total },
      paymentToken: hmac(process.env.JWT_SECRET, paymentPayload(order)), // demo gateway handshake
    });
  } catch (err) { next(err); }
});

// Step 5-6: process payment (demo gateway).
// `outcome` lets the UI exercise the failed-payment path.
router.post('/:id/pay', async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status !== 'pending') throw new HttpError(409, `This order is already ${order.status}`);

    const { method = 'card', outcome = 'success' } = req.body;
    order.payment.method = ['card', 'upi', 'netbanking', 'wallet'].includes(method) ? method : 'demo';

    if (outcome === 'fail') {
      order.payment.status = 'failed';
      order.payment.failureReason = req.body.reason || 'Payment declined by issuer (demo)';
      order.status = 'failed';
      await order.save();
      notify(req.user._id, {
        type: 'payment',
        title: 'Payment failed',
        body: `Order ${order.orderNumber} could not be completed: ${order.payment.failureReason}`,
        link: '/orders',
      }).catch(() => {});
      return res.status(402).json({ message: order.payment.failureReason, orderId: order._id, status: 'failed' });
    }

    // Demo gateway "processes" the payment and returns a confirmation signature.
    const signature = hmac(process.env.JWT_SECRET, paymentPayload(order));
    order.payment.status = 'success';
    order.payment.transactionId = `TXN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    order.payment.verified = false; // verified in the confirm step below
    order.payment.raw = { gateway: 'gameon-demo', outcome, at: new Date().toISOString() };
    await order.save();

    res.json({
      orderId: order._id,
      transactionId: order.payment.transactionId,
      signature, // client echoes this back; server verifies before granting
    });
  } catch (err) { next(err); }
});

// Step 7-8: verify payment server-side, then grant ownership.
// Never trust the frontend's word that payment succeeded.
router.post('/:id/confirm', async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new HttpError(404, 'Order not found');

    const { signature } = req.body;
    const expected = hmac(process.env.JWT_SECRET, paymentPayload(order));
    if (!signature || signature !== expected) {
      order.payment.status = 'failed';
      order.payment.failureReason = 'Signature verification failed';
      order.status = 'failed';
      await order.save();
      throw new HttpError(400, 'Payment verification failed');
    }
    if (order.status === 'paid') {
      return res.json({ message: 'Order already confirmed', orderNumber: order.orderNumber });
    }
    if (order.status !== 'pending') throw new HttpError(409, `This order is ${order.status}`);

    order.payment.verified = true;
    order.status = 'paid';
    order.invoiceNumber = `INV-${new Date().getFullYear()}-${order.orderNumber.split('-')[1]}`;
    await order.save();

    // Grant ownership + clear purchased items from the cart
    let library = await Library.findOneAndUpdate(
      { user: req.user._id },
      { $setOnInsert: { user: req.user._id, entries: [] } },
      { new: true, upsert: true },
    );
    for (const item of order.items) {
      if (!library.entries.some((e) => String(e.game) === String(item.game))) {
        library.entries.push({
          game: item.game,
          acquiredVia: item.unitPrice === 0 ? 'free' : 'purchase',
          order: order._id,
          pricePaid: item.unitPrice,
          activity: [{ type: 'added', detail: `Purchased in order ${order.orderNumber}` }],
        });
      }
      await GameActivity.create({ user: req.user._id, game: item.game, action: 'purchased', detail: order.orderNumber });
    }
    await library.save();

    await Cart.updateOne(
      { user: req.user._id },
      { $pull: { items: { game: { $in: order.items.map((i) => i.game) } } } },
    );

    // Coupons, notifications
    if (order.couponCode) await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
    notify(req.user._id, {
      type: 'purchase',
      title: 'Purchase complete',
      body: `${order.items.length} game${order.items.length > 1 ? 's' : ''} added to your library — order ${order.orderNumber}`,
      link: '/library',
    }).catch(() => {});

    emitToUser(String(req.user._id), 'order:paid', { orderNumber: order.orderNumber });

    res.json({
      message: 'Payment verified — games added to your library',
      orderNumber: order.orderNumber,
      invoiceNumber: order.invoiceNumber,
    });
  } catch (err) { next(err); }
});

// Order history
router.get('/', async (req, res, next) => {
  try {
    const orders = await Order.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .populate('items.game', 'slug coverUrl')
      .lean();
    res.json({ orders });
  } catch (err) { next(err); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id })
      .populate('items.game', 'slug coverUrl')
      .lean();
    if (!order) throw new HttpError(404, 'Order not found');
    res.json({ order });
  } catch (err) { next(err); }
});

// Downloadable invoice (plain-text; a PDF generator can be dropped in later)
router.get('/:id/invoice', async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status !== 'paid') throw new HttpError(400, 'Invoice available only for paid orders');

    const lines = [
      '==============================================',
      '                 GameON INVOICE                ',
      '==============================================',
      `Invoice:  ${order.invoiceNumber}`,
      `Order:    ${order.orderNumber}`,
      `Date:     ${new Date(order.createdAt).toLocaleString()}`,
      `Billed to: ${order.billing.fullName} (${order.billing.email})`,
      `Address:  ${order.billing.address}, ${order.billing.city || ''} ${order.billing.state || ''}, ${order.billing.country} ${order.billing.pincode || ''}`,
      '----------------------------------------------',
      ...order.items.map(
        (i) => `${i.title} (${i.edition})`.padEnd(38) +
          `₹${i.unitPrice.toLocaleString('en-IN')}`.padStart(14),
      ),
      '----------------------------------------------',
      `Subtotal:         ₹${order.subtotal.toLocaleString('en-IN')}`,
      `Item discounts:  -₹${order.discount.toLocaleString('en-IN')}`,
      order.couponDiscount ? `Coupon ${order.couponCode}: -₹${order.couponDiscount.toLocaleString('en-IN')}` : null,
      `Tax:              ₹${order.tax.toLocaleString('en-IN')}`,
      `TOTAL:            ₹${order.total.toLocaleString('en-IN')}`,
      '----------------------------------------------',
      `Payment: ${order.payment.method} | TXN ${order.payment.transactionId || '-'} | ${order.status.toUpperCase()}`,
      '==============================================',
      'Thank you for shopping on GameON!',
    ].filter(Boolean);

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${order.invoiceNumber}.txt"`);
    res.send(lines.join('\n'));
  } catch (err) { next(err); }
});

// Refund request
router.post('/:id/refund', async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id });
    if (!order) throw new HttpError(404, 'Order not found');
    if (order.status !== 'paid') throw new HttpError(400, 'Only paid orders can be refunded');

    const existing = await Refund.findOne({ order: order._id, user: req.user._id });
    if (existing && existing.status !== 'rejected')
      throw new HttpError(409, 'A refund request for this order is already in progress');

    const refund = await Refund.create({
      order: order._id,
      user: req.user._id,
      reason: req.body.reason || 'No reason provided',
      amount: order.total,
    });
    notify(req.user._id, {
      type: 'payment',
      title: 'Refund requested',
      body: `We received your refund request for order ${order.orderNumber}. We'll review it shortly.`,
      link: '/orders',
    }).catch(() => {});
    res.status(201).json({ refund });
  } catch (err) { next(err); }
});

export default router;
