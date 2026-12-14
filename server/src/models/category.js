import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    icon: { type: String, default: 'gamepad' }, // lucide icon name for the frontend
    accent: { type: String, default: '#7c3aed' }, // accent color for cards
    // Genre artwork for category cards (Steam CDN library_hero from a
    // representative game of that genre).
    cover: { type: String, default: '' },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

const Category = mongoose.model('Category', categorySchema);
export default Category;
export { Category };
