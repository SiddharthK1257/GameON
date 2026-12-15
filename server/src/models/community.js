import { defineModel } from '../db/model.js';

export const Comment = defineModel({
  name: 'Comment', table: 'comments',
  fields: {
    post: { col: 'post_id', type: 'id' },
    author: { col: 'author_id', type: 'id' },
    parent: { col: 'parent_id', type: 'id', default: null },
    body: { col: 'body', type: 'string' },
    edited: { col: 'edited', type: 'bool', default: false },
    likes: { col: 'likes_json', type: 'json', jsonArray: true, default: [] },
    reported: { col: 'reported', type: 'bool', default: false },
  },
  refs: { post: 'CommunityPost', author: 'User', parent: 'Comment' },
});

export const CommunityPost = defineModel({
  name: 'CommunityPost', table: 'community_posts',
  fields: {
    author: { col: 'author_id', type: 'id' },
    body: { col: 'body', type: 'string' },
    images: { col: 'images_json', type: 'json', jsonArray: true, default: [] },
    clips: { col: 'clips_json', type: 'json', jsonArray: true, default: [] },
    game: { col: 'game_id', type: 'id', default: null },
    group: { col: 'group_id', type: 'id', default: null },
    likes: { col: 'likes_json', type: 'json', jsonArray: true, default: [] },
    commentCount: { col: 'comment_count', type: 'int', default: 0 },
    shareCount: { col: 'share_count', type: 'int', default: 0 },
    reported: { col: 'reported', type: 'bool', default: false },
    reportCount: { col: 'report_count', type: 'int', default: 0 },
    pinned: { col: 'pinned', type: 'bool', default: false },
  },
  refs: { author: 'User', game: 'Game', group: 'Group' },
});
