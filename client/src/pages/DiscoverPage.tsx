import { useQuery } from '@tanstack/react-query';
import { Compass, ThumbsUp, ThumbsDown, Eye } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DiscoveryCard } from '../components/discovery/DiscoveryQueue';
import { GameRow } from '../components/store/GameRow';

export default function DiscoverPage() {
  const { user } = useAuth();
  const { data: stats } = useQuery({
    queryKey: ['discovery', 'stats'],
    queryFn: () => api.get('/discovery/stats').then((r) => r.data),
    enabled: !!user,
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 animate-fadeUp">
      <div className="flex items-center gap-3 mb-1">
        <span className="p-2 rounded-lg bg-accent/15 text-accent-soft"><Compass size={22} /></span>
        <h1 className="font-display text-2xl font-bold text-white">Discovery Queue</h1>
      </div>
      <p className="text-sm text-slate-500 mb-6">
        One game at a time. Mark what interests you and GameON sharpens its aim.
      </p>

      {user && stats && (
        <div className="grid grid-cols-3 gap-3 mb-6 max-w-md">
          <div className="card p-3 text-center">
            <ThumbsUp size={15} className="mx-auto text-neon-green mb-1" />
            <p className="font-display font-bold text-white">{stats.interested}</p>
            <p className="text-[11px] text-slate-500">Interested</p>
          </div>
          <div className="card p-3 text-center">
            <ThumbsDown size={15} className="mx-auto text-rose-400 mb-1" />
            <p className="font-display font-bold text-white">{stats.notInterested}</p>
            <p className="text-[11px] text-slate-500">Not interested</p>
          </div>
          <div className="card p-3 text-center">
            <Eye size={15} className="mx-auto text-neon-blue mb-1" />
            <p className="font-display font-bold text-white">{stats.seenTotal}</p>
            <p className="text-[11px] text-slate-500">Cards seen</p>
          </div>
        </div>
      )}

      <DiscoveryCard />

      {!user && (
        <p className="mt-8 text-center text-sm text-slate-500">
          <a href="/register" className="text-accent-soft hover:underline">Create an account</a> to build your personal queue.
        </p>
      )}

      <div className="mt-14">
        <GameRow title="Trending Now" params={{ trending: '1' }} moreTo="/store?trending=1" />
      </div>
    </div>
  );
}
