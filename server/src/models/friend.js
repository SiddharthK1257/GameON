import { defineModel } from '../db/model.js';

export const FriendRequest = defineModel({
  name: 'FriendRequest', table: 'friend_requests',
  fields: {
    requester: { col: 'requester_id', type: 'id' },
    recipient: { col: 'recipient_id', type: 'id' },
    status: { col: 'status', type: 'string', default: 'pending' },
  },
  refs: { requester: 'User', recipient: 'User' },
});

export const Block = defineModel({
  name: 'Block', table: 'blocks',
  fields: {
    blocker: { col: 'blocker_id', type: 'id' },
    blocked: { col: 'blocked_id', type: 'id' },
  },
  refs: { blocker: 'User', blocked: 'User' },
});
export default FriendRequest;
