import mongoose from 'mongoose';

export const NOTIFICATION_TYPES = [
  'friend_request',
  'friend_accepted',
  'message',
  'price_drop',
  'discount',
  'new_release',
  'like',
  'comment',
  'reply',
  'group_invite',
  'purchase',
  'payment',
  'security',
  'system',
  'news',
  'download',
];

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    title: { type: String, required: true },
    body: { type: String, default: '' },
    link: { type: String, default: '' }, // frontend route, e.g. /games/slug
    read: { type: Boolean, default: false, index: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true },
);

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);
export default Notification;
export { Notification };
