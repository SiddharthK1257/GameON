import { Game } from '../models/game.js';
import { HttpError } from '../middleware/error.js';

export async function assertNotOwned(userId, gameId) {
  const Library = (await import('../models/library.js')).default;
  const lib = await Library.findOne({ user: userId, 'entries.game': gameId }).lean();
  if (lib) throw new HttpError(409, 'You already own this game');
}

export async function getUserLibraryDoc(userId) {
  const Library = (await import('../models/library.js')).default;
  return Library.findOneAndUpdate({ user: userId }, { $setOnInsert: { user: userId } }, { new: true, upsert: true });
}

export function money(n) {
  return `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}
