import mongoose from 'mongoose';

// Per-user discovery queue + signal history. The queue is generated server-side
// from real catalogue data, excluding games the user already owns, has seen,
// marked interested, or marked not-interested, so nothing repeats within an
// active queue. Feedback persists so recommendations can learn from it too.
const discoveryStateSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    queue: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Game' }],
    generatedAt: { type: Date },
    seen: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Game' }], // cards shown this queue
    interested: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Game' }],
    notInterested: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Game' }],
  },
  { timestamps: true },
);

// Cap the signal arrays so the doc can't grow unbounded
const CAP = 400;
function capArray(arr) {
  if (arr.length > CAP) arr.splice(0, arr.length - CAP);
}
discoveryStateSchema.pre('save', function () {
  capArray(this.interested || []);
  capArray(this.notInterested || []);
  capArray(this.seen || []);
});

const DiscoveryState = mongoose.model('DiscoveryState', discoveryStateSchema);
export default DiscoveryState;
export { DiscoveryState };
