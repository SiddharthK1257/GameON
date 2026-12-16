import { defineModel } from '../db/model.js';
import { query } from '../config/db.js';

const Order = defineModel({
  name: 'Order',
  table: 'orders',
  fields: {
    orderNumber: { col: 'order_number', type: 'string' },
    user: { col: 'user_id', type: 'id' },
    items: { col: 'items_json', type: 'json', jsonArray: true, default: [] },
    subtotal: { col: 'subtotal', type: 'int', default: 0 },
    discount: { col: 'discount', type: 'int', default: 0 },
    tax: { col: 'tax', type: 'int', default: 0 },
    total: { col: 'total', type: 'int', default: 0 },
    couponCode: { col: 'coupon_code', type: 'string', default: null },
    couponDiscount: { col: 'coupon_discount', type: 'int', default: 0 },
    billing: { col: 'billing_json', type: 'json', default: () => ({}) },
    payment: { col: 'payment_json', type: 'json', default: () => ({}) },
    status: { col: 'status', type: 'string', default: 'pending' },
    invoiceNumber: { col: 'invoice_number', type: 'string', default: null },
  },
  refs: { user: 'User', 'items.game': 'Game' },
  extraStatics: {
    // Replaces Order.aggregate([match paid, group sum total])
    async revenueTotal() {
      const rows = await query("SELECT COALESCE(SUM(total), 0) AS total FROM orders WHERE status = 'paid'");
      return Number(rows[0].total) || 0;
    },
    // Replaces the admin $unwind+$group popular-games aggregation.
    // items[].unitPrice/title snapshots live in items_json.
    async popularGames(limit = 8) {
      const rows = await query(
        `SELECT json_extract(je.value, '$.game') AS gameId,
                json_extract(je.value, '$.title') AS title,
                COUNT(*) AS units,
                COALESCE(SUM(CAST(json_extract(je.value, '$.unitPrice') AS INTEGER)), 0) AS revenue
           FROM orders o, json_each(o.items_json) je
          WHERE o.status = 'paid'
          GROUP BY gameId, title
          ORDER BY units DESC
          LIMIT ?`,
        [Number(limit)],
      );
      return rows.map((r) => ({ _id: String(r.gameId), title: r.title, units: Number(r.units), revenue: Number(r.revenue) }));
    },
    // Replaces the admin $lookup+$unwind+$group category aggregation.
    async trendingCategories(limit = 8) {
      const rows = await query(
        `SELECT c.slug AS _id, COUNT(*) AS units
           FROM orders o, json_each(o.items_json) jt
           JOIN games g ON g.id = CAST(json_extract(jt.value, '$.game') AS INTEGER)
           JOIN json_each(g.category_slugs_json) ct
           JOIN categories c ON c.slug = CAST(ct.value AS TEXT)
          WHERE o.status = 'paid'
          GROUP BY c.slug
          ORDER BY units DESC
          LIMIT ?`,
        [Number(limit)],
      );
      return rows.map((r) => ({ _id: r._id, units: Number(r.units) }));
    },
  },
});

export default Order;
export { Order };
