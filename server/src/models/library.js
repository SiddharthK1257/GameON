import { defineModel } from '../db/model.js';

const Library = defineModel({
  name: 'Library', table: 'libraries',
  fields: {
    user: { col: 'user_id', type: 'id' },
    entries: { col: 'entries_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { user: 'User', 'entries.game': 'Game', 'entries.order': 'Order' },
});
export default Library;
export { Library };
