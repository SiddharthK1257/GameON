import bcrypt from 'bcryptjs';
import { defineModel } from '../db/model.js';

const PRIVACY = () => ({ libraryPublic: false, friendsListPublic: true, profilePublic: true });
const PREFS = () => ({
  priceDrops: true, newReleases: true, friendRequests: true,
  messages: true, community: true, purchases: true,
});

const User = defineModel({
  name: 'User',
  table: 'users',
  fields: {
    username: { col: 'username', type: 'string', transform: 'lower', trim: true },
    email: { col: 'email', type: 'string', transform: 'lower', trim: true },
    passwordHash: { col: 'password_hash', type: 'string' },
    displayName: { col: 'display_name', type: 'string', trim: true, default: '' },
    bio: { col: 'bio', type: 'string', trim: true, default: '' },
    avatarUrl: { col: 'avatar_url', type: 'string', default: '' },
    bannerUrl: { col: 'banner_url', type: 'string', default: '' },
    country: { col: 'country', type: 'string', default: '' },
    role: { col: 'role', type: 'string', default: 'user' },
    emailVerified: { col: 'email_verified', type: 'bool', default: false },
    emailVerificationToken: { col: 'email_verification_token', type: 'string', hidden: true },
    passwordResetToken: { col: 'password_reset_token', type: 'string', hidden: true },
    passwordResetExpires: { col: 'password_reset_expires', type: 'date', hidden: true },
    banned: { col: 'banned', type: 'bool', default: false },
    privacy: { col: 'privacy_json', type: 'json', default: PRIVACY },
    notificationPrefs: { col: 'notification_prefs_json', type: 'json', default: PREFS },
    lastActiveAt: { col: 'last_active_at', type: 'date', default: () => new Date() },
  },
  virtuals: {
    publicProfile(doc) {
      return {
        id: doc._id,
        username: doc.username,
        displayName: doc.displayName || doc.username,
        avatarUrl: doc.avatarUrl,
        bannerUrl: doc.bannerUrl,
        bio: doc.bio,
        country: doc.country,
        role: doc.role,
        createdAt: doc.createdAt,
        lastActiveAt: doc.lastActiveAt,
      };
    },
  },
  methods: {
    matchPassword: (doc, plain) => bcrypt.compare(String(plain), doc.passwordHash || ''),
  },
  hooks: {
    // Hash on create, and whenever the passwordHash field was assigned a new
    // plain-text value (login/reset/change flows assign then save()).
    // Already-hashed values (bcrypt) from data migration pass through.
    async beforeSave(doc, { isNew, original }) {
      const ph = doc.passwordHash;
      if (!ph || ph.startsWith('$2')) return;
      if (!isNew && original.passwordHash === ph) return;
      doc.passwordHash = await bcrypt.hash(ph, 12);
    },
  },
  statics: {
    PUBLIC_FIELDS: 'username displayName avatarUrl bannerUrl bio country role createdAt lastActiveAt privacy',
  },
});

export default User;
export { User };
