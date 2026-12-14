import mongoose from 'mongoose';

const favouriteSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    games: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Game' }],
  },
  { timestamps: true },
);

const Favourite = mongoose.model('Favourite', favouriteSchema);
export default Favourite;
export { Favourite };
