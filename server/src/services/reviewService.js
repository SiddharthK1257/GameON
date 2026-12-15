import { Review } from '../models/review.js';

// Recompute aggregates for a game after review create/update/delete.
export async function syncGameRating(gameId) {
  const agg = await Review.ratingStats(gameId);

  const { Game } = await import('../models/game.js');
  await Game.updateOne(
    { _id: gameId },
    {
      ratingAvg: agg ? Math.round(agg.avg * 10) / 10 : 0,
      ratingCount: agg?.count || 0,
      positivePercent: agg?.count ? Math.round((agg.positive / agg.count) * 100) : 0,
    },
  );
}
