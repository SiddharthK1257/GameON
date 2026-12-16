import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

import { connectDB, getPool } from './config/db.js';
import { getAllowedOrigins } from './config/cors.js';
import { initRealtime } from './services/realtime.js';
import { notFound, errorHandler } from './middleware/error.js';
import { sanitize } from './middleware/sanitize.js';
import { optionalAuth } from './middleware/auth.js';
import { Game } from './models/game.js';
import { seedDatabase } from './seed/seed.js';

import authRoutes from './routes/authRoutes.js';
import gameRoutes from './routes/gameRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import wishlistRoutes from './routes/wishlistRoutes.js';
import favouriteRoutes from './routes/favouriteRoutes.js';
import cartRoutes from './routes/cartRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import libraryRoutes from './routes/libraryRoutes.js';
import friendRoutes from './routes/friendRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import communityRoutes from './routes/communityRoutes.js';
import userRoutes from './routes/userRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import announcementRoutes from './routes/announcementRoutes.js';
import discoveryRoutes from './routes/discoveryRoutes.js';
import recommendationRoutes from './routes/recommendationRoutes.js';
import downloadRoutes from './routes/downloadRoutes.js';
import searchRoutes from './routes/searchRoutes.js';

const app = express();
const server = http.createServer(app);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: getAllowedOrigins(),
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(compression());
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

// serve uploaded files
const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

// security: strip $/. operator-shaped keys from user input before they
// reach the query layer
app.use(sanitize);

// Liveness: the process is up. Never touches the DB, exposes no internals.
const liveness = (_req, res) => res.json({ ok: true });
app.get('/health', liveness);
app.get('/api/health', liveness);

// Readiness: the DB pool answers a ping. 503 (not 200) while it cannot, so
// Render/load balancers stop routing traffic here instead of failing requests.
async function readiness(_req, res) {
  try {
    await getPool().query('SELECT 1');
    res.json({ ok: true, db: 'ready' });
  } catch {
    res.status(503).json({ ok: false, db: 'unavailable' });
  }
}
app.get('/ready', readiness);
app.get('/api/ready', readiness);

app.use(optionalAuth);

app.use('/api/auth', authRoutes);
app.use('/api/games', gameRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/favourites', favouriteRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/community', communityRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/discovery', discoveryRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/downloads', downloadRoutes);
app.use('/api/search', searchRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 4000;

connectDB()
  .then(async () => {
    // auto-seed on first boot so a fresh database is never an empty store
    if ((await Game.countDocuments()) === 0) {
      console.log('[server] empty database detected — seeding…');
      await seedDatabase();
    }
    initRealtime(server);
    server.listen(PORT, () => {
      console.log(`[server] GameON API listening on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('[server] failed to start:', err);
    process.exit(1);
  });
