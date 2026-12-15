import { defineModel } from '../db/model.js';
import { query } from '../config/db.js';

const Review = defineModel({
  name: 'Review',
  table: 'reviews',
  fields: {
    game: { col: 'game_id', type: 'id' },
    user: { col: 'user_id', type: 'id' },
    rating: { col: 'rating', type: 'int' },
    body: { col: 'body', type: 'string' },
    verifiedOwner: { col: 'verified_owner', type: 'bool', default: false },
    helpfulCount: { col: 'helpful_count', type: 'int', default: 0 },
    helpfulBy: { col: 'helpful_by_json', type: 'json', jsonArray: true, default: [] },
    reported: { col: 'reported', type: 'bool', default: false },
    reportCount: { col: 'report_count', type: 'int', default: 0 },
  },
  refs: { game: 'Game', user: 'User' },
  extraStatics: {
    // Replaces Review.aggregate(match+group avg/count/positive).
    async ratingStats(gameId) {
      const rows = await query(
        `SELECT AVG(rating) AS avg, COUNT(*) AS count,
                COALESCE(SUM(CASE WHEN rating >= 4 THEN 1 ELSE 0 END), 0) AS positive
           FROM reviews WHERE game_id = ? AND reported = 0`,
        [String(gameId)],
      );
      const r = rows[0];
      if (!r || !Number(r.count)) return null;
      return { avg: Number(r.avg), count: Number(r.count), positive: Number(r.positive) };
    },
  },
});

export default Review;
export { Review };
