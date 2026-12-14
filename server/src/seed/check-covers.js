// One-off read-only diagnostic: dump category cover state from the live DB.
import 'dotenv/config';
import mongoose from 'mongoose';

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI not set');
  process.exit(1);
}

const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 15000 }).asPromise();
const db = conn.db;

const cats = await db.collection('categories').find({}).sort({ order: 1 }).toArray();
console.log(`Atlas gameon.categories: ${cats.length} docs`);
for (const c of cats) console.log(`${c.slug.padEnd(15)} cover="${c.cover || ''}"`);

await conn.close();
