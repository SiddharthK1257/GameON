import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[a-z0-9_]{3,20}$/, 'Username must be 3-20 chars: letters, numbers, underscores'],
    },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    passwordHash: { type: String, required: true },
    displayName: { type: String, trim: true, maxlength: 40, default: '' },
    bio: { type: String, trim: true, maxlength: 300, default: '' },
    avatarUrl: { type: String, default: '' },
    bannerUrl: { type: String, default: '' },
    country: { type: String, default: '' },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    emailVerified: { type: Boolean, default: false },
    emailVerificationToken: { type: String, select: false },
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    banned: { type: Boolean, default: false },
    privacy: {
      libraryPublic: { type: Boolean, default: false },
      friendsListPublic: { type: Boolean, default: true },
      profilePublic: { type: Boolean, default: true },
    },
    notificationPrefs: {
      priceDrops: { type: Boolean, default: true },
      newReleases: { type: Boolean, default: true },
      friendRequests: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      community: { type: Boolean, default: true },
      purchases: { type: Boolean, default: true },
    },
    lastActiveAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

userSchema.pre('save', async function () {
  if (!this.isModified('passwordHash')) return;
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

userSchema.methods.matchPassword = function (plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.virtual('publicProfile').get(function () {
  return {
    id: this._id,
    username: this.username,
    displayName: this.displayName || this.username,
    avatarUrl: this.avatarUrl,
    bannerUrl: this.bannerUrl,
    bio: this.bio,
    country: this.country,
    role: this.role,
    createdAt: this.createdAt,
    lastActiveAt: this.lastActiveAt,
  };
});

// Public fields other users may see
userSchema.statics.PUBLIC_FIELDS =
  'username displayName avatarUrl bannerUrl bio country role createdAt lastActiveAt privacy';

const User = mongoose.model('User', userSchema);
export default User;
export { User };
