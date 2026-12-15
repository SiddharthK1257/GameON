import { defineModel } from '../db/model.js';

const Wishlist = defineModel({
  name: 'Wishlist', table: 'wishlists',
  fields: {
    user: { col: 'user_id', type: 'id' },
    items: { col: 'items_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { user: 'User', 'items.game': 'Game' },
});
export default Wishlist;
export { Wishlist };
