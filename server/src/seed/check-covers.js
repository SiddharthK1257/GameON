// Read-only diagnostic: dump category cover state from the MySQL DB.
import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { Category } from '../models/category.js';

await connectDB();
const cats = await Category.find().sort({ order: 1 }).lean();
console.log(`MySQL categories: ${cats.length} rows`);
for (const c of cats) console.log(`${c.slug.padEnd(15)} cover="${c.cover || ''}"`);
await disconnectDB();
