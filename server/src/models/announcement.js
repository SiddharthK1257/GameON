import mongoose from 'mongoose';

const announcementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    body: { type: String, default: '', maxlength: 4000 },
    imageUrl: { type: String, default: '' }, // banner image
    badge: {
      type: String,
      enum: ['news', 'sale', 'event', 'update', 'feature'],
      default: 'news',
    },
    link: { type: String, default: '' }, // frontend route, e.g. /store?onSale=1
    // Popup behaviour: only announcements flagged important+published pop on open,
    // and only for users who have not read them.
    important: { type: Boolean, default: false },
    published: { type: Boolean, default: false },
    // optional scheduling window (pop/visible between these dates)
    startsAt: { type: Date },
    endsAt: { type: Date },
    publishedAt: { type: Date },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true },
);

announcementSchema.index({ published: 1, publishedAt: -1 });

const Announcement = mongoose.model('Announcement', announcementSchema);

// One read record per user per announcement — powers "don't show twice"
const announcementReadSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    announcement: { type: mongoose.Schema.Types.ObjectId, ref: 'Announcement', required: true, index: true },
    readAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
announcementReadSchema.index({ user: 1, announcement: 1 }, { unique: true });

const AnnouncementRead = mongoose.model('AnnouncementRead', announcementReadSchema);

export default Announcement;
export { Announcement, AnnouncementRead };
