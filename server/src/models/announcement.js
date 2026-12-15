import { defineModel } from '../db/model.js';

const Announcement = defineModel({
  name: 'Announcement', table: 'announcements',
  fields: {
    title: { col: 'title', type: 'string' },
    body: { col: 'body', type: 'string', default: '' },
    imageUrl: { col: 'image_url', type: 'string', default: '' },
    badge: { col: 'badge', type: 'string', default: 'news' },
    link: { col: 'link', type: 'string', default: '' },
    important: { col: 'important', type: 'bool', default: false },
    published: { col: 'published', type: 'bool', default: false },
    startsAt: { col: 'starts_at', type: 'date', default: null },
    endsAt: { col: 'ends_at', type: 'date', default: null },
    publishedAt: { col: 'published_at', type: 'date', default: null },
    createdBy: { col: 'created_by', type: 'id', default: null },
  },
  refs: { createdBy: 'User' },
});

const AnnouncementRead = defineModel({
  name: 'AnnouncementRead', table: 'announcement_reads',
  fields: {
    user: { col: 'user_id', type: 'id' },
    announcement: { col: 'announcement_id', type: 'id' },
    readAt: { col: 'read_at', type: 'date', default: () => new Date() },
  },
  refs: { user: 'User', announcement: 'Announcement' },
});

export default Announcement;
export { Announcement, AnnouncementRead };
