import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Megaphone, ArrowRight, Sparkles } from 'lucide-react';
import { api, formatDate, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import { BADGE_STYLE } from '../components/news/AnnouncementPopup';
import { SantaAnimation } from '../components/seasonal/Santa';
import type { Announcement } from '../components/types-extra';

export default function NewsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['announcements', 'list', user?.id || 'anon'],
    queryFn: () => api.get('/announcements?limit=30').then((r) => r.data),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/announcements/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['announcements'] }),
  });

  if (isLoading) return <Loading label="Loading news…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const announcements: Announcement[] = data?.announcements || [];

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 animate-fadeUp relative">
      <SantaAnimation className="absolute top-2 right-2 sm:right-6 w-24 sm:w-32 z-20" />
      <div className="flex items-center gap-3 mb-1">
        <span className="p-2 rounded-lg bg-accent/15 text-accent-soft"><Megaphone size={20} /></span>
        <h1 className="font-display text-2xl font-bold text-white">GameON News</h1>
      </div>
      <p className="text-sm text-slate-500 mb-8">Official announcements, sales and platform updates.</p>

      {announcements.length === 0 ? (
        <EmptyState title="No announcements yet" subtitle="Store news and events will appear here." />
      ) : (
        <div className="space-y-4">
          {announcements.map((a) => (
            <article key={a._id} className={`card p-5 ${!a.read && user ? 'border-accent/40' : ''}`}>
              <div className="flex items-center gap-2 text-xs mb-2 flex-wrap">
                <span className={`chip ${BADGE_STYLE[a.badge] || BADGE_STYLE.news} font-semibold`}>
                  {a.badge === 'news' ? <><Sparkles size={11} className="inline mr-1 -mt-0.5" />News</> : a.badge}
                </span>
                {!a.read && user && <span className="chip bg-accent/15 text-accent-soft">new</span>}
                <span className="text-slate-500 ml-auto" title={formatDate(a.publishedAt || a.createdAt)}>
                  {timeAgo(a.publishedAt || a.createdAt)}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-white">{a.title}</h2>
              <p className="mt-2 text-sm text-slate-400 whitespace-pre-line">{a.body}</p>
              <div className="mt-4 flex items-center gap-3">
                {a.link && (
                  <Link to={a.link} className="btn-secondary text-xs" onClick={() => user && markRead.mutate(a._id)}>
                    Open <ArrowRight size={12} />
                  </Link>
                )}
                {!a.read && user && (
                  <button className="text-xs text-slate-500 hover:text-slate-300" onClick={() => markRead.mutate(a._id)}>
                    Mark as read
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
