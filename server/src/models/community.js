import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
  {
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null }, // replies
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    edited: { type: Boolean, default: false },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reported: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export const Comment = mongoose.models.Comment || mongoose.model('Comment', commentSchema);

const postSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    body: { type: String, required: true, trim: true, maxlength: 5000 },
    images: [String],
    clips: [String], // video URLs
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', default: null }, // attached game
    group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', default: null },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    commentCount: { type: Number, default: 0 },
    shareCount: { type: Number, default: 0 },
    reported: { type: Boolean, default: false },
    reportCount: { type: Number, default: 0 },
    pinned: { type: Boolean, default: false },
  },
  { timestamps: true },
);

postSchema.index({ createdAt: -1 });
postSchema.index({ 'likes': 1 });

export const CommunityPost = mongoose.models.CommunityPost || mongoose.model('CommunityPost', postSchema);
