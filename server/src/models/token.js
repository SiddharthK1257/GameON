import { defineModel } from '../db/model.js';

const Token = defineModel({
  name: 'Token', table: 'tokens',
  fields: {
    tokenHash: { col: 'token_hash', type: 'string' },
    user: { col: 'user_id', type: 'id' },
    purpose: { col: 'purpose', type: 'string' },
    expiresAt: { col: 'expires_at', type: 'date' },
  },
  refs: { user: 'User' },
});
export default Token;
export { Token };
