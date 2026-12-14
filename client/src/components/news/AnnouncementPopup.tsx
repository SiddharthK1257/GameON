import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Megaphone, X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { api, formatDate, timeAgo } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Logo } from '../brand/Logo';
import type { Announcement } from '../types-extra';

const BADGE_STYLE: Record<string, string> = {
  news: 'bg-neon-blue/15 text-neon-blue',
  sale: 'bg-neon-green/15 text-neon-green',
  event: 'bg-accent/20 text-accent-soft',
  update: 'bg-amber-500/15 text-amber-400',
  feature: 'bg-neon-pink/15 text-neon-pink',
};

export function AnnouncementPopup() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [dismissedThisVisit, setDismissed] = useState<string[]>([]);

  const { data } = useQuery({
    queryKey: ['announcements', 'popup', user?.id || 'anon'],
    queryFn: () => api.get('/announcements/popup').then((r) => r.data),
    staleTime: 60_000,
  });

  useEffect(() => {
    const a = data?.announcement;
    if (a && !dismissedThisVisit.includes(a._id)) {
      const t = setTimeout(() => setOpen(true), 900); // let the intro finish first
      return () => clearTimeout(t);
    }
  }, [data, dismissedThisVisit]);

  const close = async (markRead: boolean) => {
    const a = data?.announcement;
    setOpen(false);
    if (a) {
      setDismissed((d) => [...d, a._id]);
      if (markRead && user) {
        try {
          await api.post(`/announcements/${a._id}/read`);
          qc.invalidateQueries({ queryKey: ['announcements'] });
        } catch { /* non-fatal */ }
      }
    }
  };

  const a: Announcement | undefined = data?.announcement;
  if (!a) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[120] grid place-items-center p-4 bg-ink-950/70 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => close(false)}
          role="dialog"
          aria-modal="true"
          aria-label="GameON announcement"
        >
          <motion.div
            className="card w-full max-w-lg overflow-hidden shadow-card"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* banner */}
            <div className="relative h-40 bg-gradient-to-br from-accent/40 via-ink-800 to-neon-blue/25">
              {a.imageUrl ? (
                <img src={a.imageUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <div className="absolute inset-0 grid place-items-center">
                  <div className="flex flex-col items-center gap-2 opacity-90">
                    <Logo size={44} withWordmark={false} />
                    <span className="font-display text-xl font-bold text-white/90">GameON News</span>
                  </div>
                </div>
              )}
              <button
                onClick={() => close(false)}
                className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-ink-950/60 text-slate-300 hover:text-white"
                aria-label="Close announcement"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5">
              <div className="flex items-center gap-2 text-xs mb-2">
                <span className="chip bg-accent/15 text-accent-soft font-semibold">
                  <Megaphone size={11} className="inline mr-1 -mt-0.5" /> Official GameON News
                </span>
                {a.badge !== 'news' && <span className={`chip ${BADGE_STYLE[a.badge]}`}>{a.badge}</span>}
                <span className="text-slate-500 ml-auto">{formatDate(a.publishedAt || a.createdAt)}</span>
              </div>
              <h2 className="font-display text-xl font-bold text-white">{a.title}</h2>
              <p className="mt-2 text-sm text-slate-400 line-clamp-4">{a.body}</p>
              <div className="mt-5 flex items-center gap-3">
                {a.link && (
                  <Link to={a.link} className="btn-primary" onClick={() => close(true)}>
                    Read more <ArrowRight size={14} />
                  </Link>
                )}
                <Link to="/news" className="btn-ghost text-sm" onClick={() => close(true)}>
                  All news
                </Link>
                <button className="ml-auto text-xs text-slate-500 hover:text-slate-300" onClick={() => close(true)}>
                  Dismiss
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export { BADGE_STYLE };
