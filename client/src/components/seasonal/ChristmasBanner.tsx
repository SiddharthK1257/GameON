import { Link } from 'react-router-dom';
import { Snowflake, Gift } from 'lucide-react';

// Seasonal banner shown in Christmas theme — deep discounts + free games CTA.
export function ChristmasBanner() {
  return (
    <section className="mx-auto max-w-7xl px-4 mt-14">
      <div className="relative overflow-hidden rounded-2xl border border-sky-500/20 p-8 md:p-10 seasonal-card">
        {/* decorative snow caps */}
        <div aria-hidden className="absolute -top-10 -right-10 w-56 h-56 rounded-full bg-sky-400/10 blur-2xl" />
        <div aria-hidden className="absolute -bottom-16 -left-8 w-64 h-64 rounded-full bg-accent/15 blur-3xl" />
        <div className="relative flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1">
            <span className="chip bg-sky-400/15 text-sky-300 font-semibold mb-3">
              <Snowflake size={12} className="inline mr-1 -mt-0.5" /> Christmas Sale
            </span>
            <h2 className="font-display text-3xl md:text-4xl font-bold text-white">
              The Winter Sale <span className="text-sky-300">is live</span>
            </h2>
            <p className="mt-2 text-slate-300 max-w-lg text-sm md:text-base">
              Up to 90% off across the catalogue, plus free games to claim through the holidays.
              Cozy sims, co-op survival and story adventures for the season.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/store?onSale=1" className="btn-primary">
                <Gift size={15} /> Shop Winter Deals
              </Link>
              <Link to="/store?free=1" className="btn-secondary">Free Games</Link>
            </div>
          </div>
          <div className="hidden md:flex flex-col gap-2 text-right shrink-0">
            <span className="font-display text-5xl font-bold text-sky-300">-90%</span>
            <span className="text-xs text-slate-400 uppercase tracking-widest">max discount</span>
          </div>
        </div>
      </div>
    </section>
  );
}
