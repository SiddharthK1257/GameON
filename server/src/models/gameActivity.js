import { defineModel } from '../db/model.js';

const GameActivity = defineModel({
  name: 'GameActivity', table: 'game_activities',
  fields: {
    user: { col: 'user_id', type: 'id' },
    game: { col: 'game_id', type: 'id' },
    action: { col: 'action', type: 'string' },
    minutes: { col: 'minutes', type: 'int', default: 0 },
    detail: { col: 'detail', type: 'string', default: '' },
  },
  refs: { user: 'User', game: 'Game' },
});
export default GameActivity;
export { GameActivity };
