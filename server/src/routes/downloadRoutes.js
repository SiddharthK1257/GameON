import { Router } from 'express';
import { Game } from '../models/game.js';
import { Library } from '../models/library.js';
import { InstallRecord, STATUS } from '../models/installRecord.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/error.js';
import { notify } from '../services/realtime.js';

const router = Router();
router.use(requireAuth);

const GAME_FIELDS =
  'slug title coverUrl bannerUrl developer publisher price discountPercent isFree platforms categorySlugs';

// GET /api/downloads — owned games with real install state
router.get('/', async (req, res, next) => {
  try {
    const lib = await Library.findOne({ user: req.user._id }).lean();
    const entries = lib?.entries || [];
    if (!entries.length) return res.json({ items: [], statuses: STATUS });

    const records = await InstallRecord.find({ user: req.user._id }).lean();
    const byGame = new Map(records.map((r) => [String(r.game), r]));

    const games = await Game.find({ _id: { $in: entries.map((e) => e.game) } })
      .select(`${GAME_FIELDS} sysRequirements`)
      .lean();
    const byId = new Map(games.map((g) => [String(g._id), g]));

    const items = entries
      .map((e) => {
        const g = byId.get(String(e.game));
        if (!g) return null;
        const rec = byGame.get(String(e.game));
        return {
          gameId: String(e.game),
          slug: g.slug,
          title: g.title,
          coverUrl: g.coverUrl,
          acquiredVia: e.acquiredVia,
          acquiredAt: e.addedAt || e.createdAt,
          status: rec?.status || 'not_installed',
          installDir: rec?.installDir || '',
          installedAt: rec?.installedAt || null,
          notes: rec?.notes || '',
        };
      })
      .filter(Boolean);

    res.json({ items, statuses: STATUS });
  } catch (err) { next(err); }
});

// GET /api/downloads/:gameId/manifest — verified package metadata for one owned game
router.get('/:gameId/manifest', async (req, res, next) => {
  try {
    const lib = await Library.findOne({ user: req.user._id, 'entries.game': req.params.gameId }).lean();
    if (!lib) throw new HttpError(403, 'You do not own this game — purchases grant download entitlements');

    const game = await Game.findById(req.params.gameId).select(`${GAME_FIELDS} sysRequirements`).lean();
    if (!game) throw new HttpError(404, 'Game not found');

    const rec = await InstallRecord.findOne({ user: req.user._id, game: req.params.gameId }).lean();

    res.json({
      manifest: {
        game: {
          slug: game.slug,
          title: game.title,
          developer: game.developer,
          publisher: game.publisher,
          platforms: game.platforms,
        },
        // Where the installer actually comes from. GameON does not host
        // publisher binaries; the manifest points at the publisher's own
        // official distribution channel for the platforms we list.
        distribution: {
          type: 'publisher_redirect',
          storeUrl: game.publisher ? `https://store.steampowered.com/search/?term=${encodeURIComponent(game.title)}` : '',
          note: 'GameON grants the library entitlement. Installer downloads run through the publisher\'s official channel or the future GameON Desktop Launcher.',
        },
        installState: rec ? { status: rec.status, installDir: rec.installDir, installedAt: rec.installedAt } : { status: 'not_installed' },
      },
    });
  } catch (err) { next(err); }
});

// PUT /api/downloads/:gameId/status — record real install state
router.put('/:gameId/status', async (req, res, next) => {
  try {
    const { status, installDir, notes } = req.body;
    if (!STATUS.includes(status)) throw new HttpError(400, `status must be one of: ${STATUS.join(', ')}`);

    const lib = await Library.findOne({ user: req.user._id, 'entries.game': req.params.gameId }).lean();
    if (!lib) throw new HttpError(403, 'You do not own this game');

    const update = { status };
    if (installDir !== undefined) update.installDir = String(installDir).slice(0, 300);
    if (notes !== undefined) update.notes = String(notes).slice(0, 300);
    if (status === 'installed') update.installedAt = new Date();

    const rec = await InstallRecord.findOneAndUpdate(
      { user: req.user._id, game: req.params.gameId },
      { $set: update, $setOnInsert: { user: req.user._id, game: req.params.gameId } },
      { upsert: true, new: true },
    );
    if (status === 'installed' || status === 'queued' || status === 'installing') {
      const game = await Game.findById(req.params.gameId).select('title slug').lean();
      notify(req.user._id, {
        type: 'download',
        title: status === 'installed' ? 'Download complete' : 'Download started',
        body: game ? `${game.title} — install state marked as ${status.replace('_', ' ')}.` : `Install state marked as ${status}.`,
        link: '/downloads',
      }).catch(() => {});
    }
    res.json({ record: rec });
  } catch (err) { next(err); }
});

export default router;
