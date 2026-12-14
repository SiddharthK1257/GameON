import mongoose from 'mongoose';

const discussionSchema = new mongoose.Schema(
  {
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, required: true, trim: true, maxlength: 8000 },
    category: {
      type: String,
      enum: ['general', 'tips', 'bug', 'update', 'question'],
      default: 'general',
    },
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    replyCount: { type: Number, default: 0 },
    pinned: { type: Boolean, default: false },
    locked: { type: Boolean, default: false },
  },
  { timestamps: true },
);

discussionSchema.index({ game: 1, createdAt: -1 });

const replySchema = new mongoose.Schema(
  {
    discussion: { type: mongoose.Schema.Types.ObjectId, ref: 'Discussion', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    upvotes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true },
);

export const Discussion = mongoose.models.Discussion || mongoose.model('Discussion', discussionSchema);
export const DiscussionReply = mongoose.models.DiscussionReply || mongoose.model('DiscussionReply', replySchema);

const groupSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 60 },
    slug: { type: String, required: true, unique: true, index: true },
    description: { type: String, default: '', maxlength: 1000 },
    coverUrl: { type: String, default: '' },
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', default: null },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    announcements: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost' }],
  },
  { timestamps: true },
);

groupSchema.index({ members: 1 });

export const Group = mongoose.models.Group || mongoose.model('Group', groupSchema);
