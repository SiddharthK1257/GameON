import { defineModel } from '../db/model.js';

const Refund = defineModel({
  name: 'Refund', table: 'refunds',
  fields: {
    order: { col: 'order_id', type: 'id' },
    user: { col: 'user_id', type: 'id' },
    reason: { col: 'reason', type: 'string' },
    amount: { col: 'amount', type: 'int', default: 0 },
    status: { col: 'status', type: 'string', default: 'pending' },
    adminNote: { col: 'admin_note', type: 'string', default: '' },
    processedBy: { col: 'processed_by', type: 'id', default: null },
    processedAt: { col: 'processed_at', type: 'date', default: null },
  },
  refs: { order: 'Order', user: 'User', processedBy: 'User' },
});
export default Refund;
export { Refund };
