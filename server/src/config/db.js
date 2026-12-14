import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mem = null;

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  const opts = { serverSelectionTimeoutMS: 10000 };

  if (uri) {
    try {
      // Default to the "gameon" database when the URI omits a database path
      const hasDbName = /mongodb(\+srv)?:\/\/[^/]+\/[^?]+/.test(uri);
      await mongoose.connect(uri, hasDbName ? opts : { ...opts, dbName: 'gameon' });
      console.log(`[db] connected to MongoDB (${mongoose.connection.name})`);
      return 'mongo';
    } catch (err) {
      console.warn('[db] MONGODB_URI connection failed:', err.message);
      console.warn('[db] falling back to in-memory database');
    }
  }

  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri('gameon'), opts);
  process.env.USING_MEMORY_DB = '1';
  console.log('[db] using in-memory MongoDB (data resets on restart — set MONGODB_URI for persistence)');
  return 'memory';
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (mem) await mem.stop();
}
