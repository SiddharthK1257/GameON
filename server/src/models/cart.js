import { defineModel } from '../db/model.js';

const Cart = defineModel({
  name: 'Cart', table: 'carts',
  fields: {
    user: { col: 'user_id', type: 'id' },
    items: { col: 'items_json', type: 'json', jsonArray: true, default: [] },
    couponCode: { col: 'coupon_code', type: 'string', default: null },
  },
  refs: { user: 'User', 'items.game': 'Game' },
});
export default Cart;
export { Cart };
