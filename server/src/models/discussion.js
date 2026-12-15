import { defineModel } from '../db/model.js';

export const Discussion = defineModel({
  name: 'Discussion', table: 'discussions',
  fields: {
    game: { col: 'game_id', type: 'id' },
    author: { col: 'author_id', type: 'id' },
    title: { col: 'title', type: 'string' },
    body: { col: 'body', type: 'string' },
    category: { col: 'category', type: 'string', default: 'general' },
    upvotes: { col: 'upvotes_json', type: 'json', jsonArray: true, default: [] },
    replyCount: { col: 'reply_count', type: 'int', default: 0 },
    pinned: { col: 'pinned', type: 'bool', default: false },
    locked: { col: 'locked', type: 'bool', default: false },
  },
  refs: { game: 'Game', author: 'User' },
});

export const DiscussionReply = defineModel({
  name: 'DiscussionReply', table: 'discussion_replies',
  fields: {
    discussion: { col: 'discussion_id', type: 'id' },
    author: { col: 'author_id', type: 'id' },
    body: { col: 'body', type: 'string' },
    upvotes: { col: 'upvotes_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { discussion: 'Discussion', author: 'User' },
});

export const Group = defineModel({
  name: 'Group', table: 'groups',
  fields: {
    name: { col: 'name', type: 'string' },
    slug: { col: 'slug', type: 'string' },
    description: { col: 'description', type: 'string', default: '' },
    coverUrl: { col: 'cover_url', type: 'string', default: '' },
    game: { col: 'game_id', type: 'id', default: null },
    owner: { col: 'owner_id', type: 'id' },
    admins: { col: 'admins_json', type: 'json', jsonArray: true, default: [] },
    members: { col: 'members_json', type: 'json', jsonArray: true, default: [] },
    announcements: { col: 'announcements_json', type: 'json', jsonArray: true, default: [] },
  },
  refs: { game: 'Game', owner: 'User', admins: 'User', members: 'User', announcements: 'CommunityPost' },
});
