import mongoose from 'mongoose';

// Honest download/install bookkeeping for owned games.
//
// A browser tab cannot write to the user's disk like Steam can, so GameON does
// not pretend to stream game files. This record tracks the real installation
// state the user maintains (until the future GameON Desktop Launcher takes over
// via its API), plus the verified metadata GameON holds about the package.
const STATUS = ['not_installed', 'queued', 'installing', 'installed', 'update_available'];

const installRecordSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    game: { type: mongoose.Schema.Types.ObjectId, ref: 'Game', required: true, index: true },
    status: { type: String, enum: STATUS, default: 'not_installed' },
    installDir: { type: String, default: '' }, // optional note where the user installed it
    installedAt: { type: Date },
    notes: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true },
);
installRecordSchema.index({ user: 1, game: 1 }, { unique: true });

const InstallRecord = mongoose.model('InstallRecord', installRecordSchema);
export default InstallRecord;
export { InstallRecord, STATUS };
