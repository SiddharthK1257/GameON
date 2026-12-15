import { defineModel } from '../db/model.js';

export const Conversation = defineModel({
  name: 'Conversation', table: 'conversations',
  fields: {
    type: { col: 'type', type: 'string', default: 'direct' },
    participants: { col: 'participants_json', type: 'json', jsonArray: true, default: [] },
    name: { col: 'name', type: 'string', default: '' },
    avatarUrl: { col: 'avatar_url', type: 'string', default: '' },
    createdBy: { col: 'created_by', type: 'id', default: null },
    lastMessage: { col: 'last_message_json', type: 'json', default: null },
  },
  refs: { createdBy: 'User' },
});

export const Message = defineModel({
  name: 'Message', table: 'messages',
  timestamps: false, createdAtOnly: true,
  fields: {
    conversation: { col: 'conversation_id', type: 'id' },
    sender: { col: 'sender_id', type: 'id' },
    body: { col: 'body', type: 'string', default: '' },
    imageUrl: { col: 'image_url', type: 'string', default: '' },
  },
  refs: { conversation: 'Conversation', sender: 'User' },
});
