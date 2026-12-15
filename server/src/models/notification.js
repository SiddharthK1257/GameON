import { defineModel } from '../db/model.js';

export const NOTIFICATION_TYPES = [
  'friend_request','friend_accepted','message','price_drop','discount','new_release',
  'like','comment','reply','group_invite','purchase','payment','security','system','news','download',
];

const Notification = defineModel({
  name: 'Notification', table: 'notifications',
  fields: {
    user: { col: 'user_id', type: 'id' },
    type: { col: 'type', type: 'string' },
    title: { col: 'title', type: 'string' },
    body: { col: 'body', type: 'string', default: '' },
    link: { col: 'link', type: 'string', default: '' },
    read: { col: 'read', type: 'bool', default: false },
    meta: { col: 'meta_json', type: 'json', default: () => ({}) },
  },
  refs: { user: 'User' },
});
export default Notification;
export { Notification };
