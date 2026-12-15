import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Megaphone, ArrowRight, Sparkles } from 'lucide-react';
import { api, timeAgo } from '../../lib/api';
import { BADGE_STYLE } from './AnnouncementPopup';
import { SantaAnimation } from '../seasonal/Santa';

// Homepage strip of the latest official announcements.
export function NewsStrip() {
  const { data } = useQuery({
    queryKey: ['announcements', 'list', 'home'],
    queryFn: () => api.get('/announcements?limit=3').then((r) => r.data),
    staleTime: 120_000,
  });
  const announcements = data?.announcements || [];
  if (!announcements.length) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 mt-10 relative">
      <SantaAnimation className="absolute -top-24 right-2 sm:right-8 w-24 sm:w-32 z-20" />
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Megaphone size={18} className="text-accent-soft" /> GameON News
        </h2>
        <Link to="/news" className="text-xs text-accent-soft hover:underline">All news</Link>
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        {announcements.map((a: any) => (
          <Link
            key={a._id}
            to={a.link || '/news'}
            className="card p-4 hover:border-accent/50 transition-all group"
          >
            <div className="flex items-center gap-2 text-[11px] mb-1.5">
              <span className={`chip ${BADGE_STYLE[a.badge] || BADGE_STYLE.news}`}>{a.badge}</span>
              <span className="text-slate-500">{timeAgo(a.publishedAt || a.createdAt)}</span>
            </div>
            <p className="font-semibold text-sm text-slate-100 group-hover:text-accent-soft line-clamp-1">{a.title}</p>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{a.body}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

// Small newsletter signup — stores the email in localStorage pending a real
// mail service; no fake "subscribed" server call.
export function NewsletterSection() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(() => {
    try { return localStorage.getItem('gameon.newsletter') === '1'; } catch { return false; }
  });
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError('Enter a valid email address');
      return;
    }
    try {
      localStorage.setItem('gameon.newsletter', email);
      localStorage.setItem('gameon.newsletter', '1');
    } catch { /* private mode */ }
    setDone(true);
  };

  return (
    <section className="mx-auto max-w-7xl px-4 mt-14">
      <div className="card p-8 text-center relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none opacity-40"
          style={{ background: 'radial-gradient(600px 200px at 50% 0%, rgba(139,92,246,0.25), transparent 70%)' }} />
        <div className="relative">
          <Sparkles className="mx-auto text-accent-soft mb-3" size={26} />
          <h2 className="font-display text-xl font-bold text-white">GameON Newsletter</h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Weekly drops, sale alerts and community highlights — straight to your inbox.
          </p>
          {done ? (
            <p className="mt-4 text-sm text-neon-green flex items-center justify-center gap-1.5">
              <Sparkles size={14} /> You're on the list — welcome aboard!
            </p>
          ) : (
            <form onSubmit={submit} className="mt-4 flex gap-2 max-w-sm mx-auto">
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setError(''); }}
                placeholder="you@example.com"
                className="input"
                aria-label="Email address"
              />
              <button className="btn-primary shrink-0">Subscribe</button>
            </form>
          )}
          {error && <p className="mt-2 text-xs text-rose-400">{error}</p>}
        </div>
      </div>
    </section>
  );
}
