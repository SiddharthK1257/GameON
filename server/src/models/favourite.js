import { defineModel } from '../db/model.js';

const Favourite = defineModel({
  name: 'Favourite', table: 'favourites',
  fields: {
    user: { col: 'user_id', type: 'id' },
    games: { col: 'games_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { user: 'User' },
});
export default Favourite;
export { Favourite };
