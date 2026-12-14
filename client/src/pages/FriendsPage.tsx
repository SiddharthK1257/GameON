import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, UserPlus, Check, X, MessageCircle, Ban, Clock } from 'lucide-react';
import { api, getErrorMessage, timeAgo } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useToast } from '../App';
import { Avatar } from '../components/UserMenu';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { User } from '../lib/types';

export default function FriendsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<'online' | 'all' | 'requests' | 'suggestions'>('online');
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<User[] | null>(null);

  const { data: friendsData, isLoading, error, refetch } = useQuery({
    queryKey: ['friends'],
    queryFn: () => api.get('/friends').then((r) => r.data),
  });
  const { data: reqData } = useQuery({
    queryKey: ['friend-requests'],
    queryFn: () => api.get('/friends/requests').then((r) => r.data),
  });
  const { data: sugData } = useQuery({
    queryKey: ['friend-suggestions'],
    queryFn: () => api.get('/friends/suggestions').then((r) => r.data),
  });

  // live presence
  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  useState(() => {
    const s = getSocket();
    s.on('presence:sync', (ids: string[]) => setOnlineIds(new Set(ids)));
    return undefined;
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['friends'] });
    qc.invalidateQueries({ queryKey: ['friend-requests'] });
    qc.invalidateQueries({ queryKey: ['friend-suggestions'] });
  };

  const act = useMutation({
    mutationFn: ({ path, method = 'post', body }: { path: string; method?: string; body?: any }) =>
      (method === 'delete' ? api.delete(path) : api.post(path, body || {})),
    onSuccess: (res) => { if (res.data?.message) toast(res.data.message, 'success'); invalidate(); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const doSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim().length < 2) return;
    try {
      const { data } = await api.get('/friends/search', { params: { q: search.trim() } });
      setSearchResults(data.users);
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    }
  };

  if (isLoading) return <Loading label="Loading friends…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;

  const friends: User[] = friendsData?.friends || [];
  const online = friends.filter((f) => onlineIds.has(String((f as any)._id || f.id)) || f.online);
  const incoming = reqData?.incoming || [];
  const outgoing = reqData?.outgoing || [];
  const suggestions: User[] = sugData?.suggestions || [];

  const isOnline = (u: any) => onlineIds.has(String(u._id || u.id)) || u.online;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-1">Friends</h1>
      <p className="text-sm text-slate-500 mb-6">
        {online.length} online · {friends.length} total{incoming.length ? ` · ${incoming.length} pending request${incoming.length > 1 ? 's' : ''}` : ''}
      </p>

      <form onSubmit={doSearch} className="relative mb-6 max-w-md">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search players by username or name…" className="input pl-9" />
      </form>

      {searchResults !== null && (
        <section className="mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display font-bold text-white">Search results</h2>
            <button className="text-xs text-slate-500 hover:text-white" onClick={() => { setSearchResults(null); setSearch(''); }}>Clear</button>
          </div>
          {searchResults.length === 0 ? (
            <p className="text-sm text-slate-500">No players found.</p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {searchResults.map((u) => (
                <UserCard
                  key={(u as any)._id || u.id}
                  user={u}
                  online={isOnline(u)}
                  onAdd={(body) => act.mutate({ path: `/friends/request`, method: 'post' }, body)}
                  addBody={{ userId: (u as any)._id || u.id }}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <div className="flex gap-1 border-b border-ink-700 mb-6 overflow-x-auto">
        {([
          ['online', `Online (${online.length})`],
          ['all', `All (${friends.length})`],
          ['requests', `Requests (${incoming.length})`],
          ['suggestions', 'Suggestions'],
        ] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 -mb-px ${tab === k ? 'border-accent text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'online' && (online.length ? (
        <div className="grid sm:grid-cols-2 gap-3">{online.map((f) => <FriendCard key={(f as any)._id || f.id} u={f} act={act} isOnline />)}</div>
      ) : <EmptyState title="No friends online" subtitle="When friends come online they'll appear here." />)}

      {tab === 'all' && (friends.length ? (
        <div className="grid sm:grid-cols-2 gap-3">{friends.map((f) => <FriendCard key={(f as any)._id || f.id} u={f} act={act} isOnline={isOnline(f)} />)}</div>
      ) : <EmptyState title="No friends yet" subtitle="Search for players above or check suggestions." />)}

      {tab === 'requests' && (
        <div className="space-y-6">
          <section>
            <h2 className="font-semibold text-white mb-3">Incoming ({incoming.length})</h2>
            {incoming.length === 0 ? <p className="text-sm text-slate-500">No pending requests.</p> : (
              <div className="grid sm:grid-cols-2 gap-3">
                {incoming.map((r: any) => (
                  <UserCard key={r.id} user={r.user} online={isOnline(r.user)} actions={
                    <div className="flex gap-1">
                      <button className="btn-primary px-2 py-1 text-xs" onClick={() => act.mutate({ path: `/friends/requests/${r.id}/accept` })}><Check size={12} /> Accept</button>
                      <button className="btn-secondary px-2 py-1 text-xs" onClick={() => act.mutate({ path: `/friends/requests/${r.id}/decline` })}><X size={12} /> Decline</button>
                    </div>
                  } />
                ))}
              </div>
            )}
          </section>
          {outgoing.length > 0 && (
            <section>
              <h2 className="font-semibold text-white mb-3">Sent ({outgoing.length})</h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {outgoing.map((r: any) => (
                  <UserCard key={r.id} user={r.user} online={isOnline(r.user)} actions={
                    <button className="btn-ghost px-2 py-1 text-xs text-slate-400" onClick={() => act.mutate({ path: `/friends/requests/${r.id}`, method: 'delete' })}>Cancel</button>
                  } />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'suggestions' && (suggestions.length ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {suggestions.map((u) => (
            <UserCard
              key={(u as any)._id || u.id}
              user={u}
              online={isOnline(u)}
              subtitle={u.mutualFriends ? `${u.mutualFriends} mutual friends` : 'Recently active'}
              onAdd={(body) => act.mutate({ path: '/friends/request', method: 'post' }, body)}
              addBody={{ userId: (u as any)._id || u.id }}
            />
          ))}
        </div>
      ) : <EmptyState title="No suggestions" subtitle="Play more games and add friends to get recommendations." />)}
    </div>
  );
}

function FriendCard({ u, act, isOnline }: { u: any; act: any; isOnline?: boolean }) {
  return (
    <div className="card p-3 flex items-center gap-3">
      <Link to={`/u/${u.username}`} className="relative">
        <Avatar user={u} size={44} />
        {isOnline && <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-neon-green border-2 border-ink-850" />}
      </Link>
      <div className="flex-1 min-w-0">
        <Link to={`/u/${u.username}`} className="font-semibold text-sm text-slate-100 hover:text-accent-soft truncate block">{u.displayName || u.username}</Link>
        <p className="text-xs text-slate-500">@{u.username} · {isOnline ? <span className="text-neon-green">Online</span> : u.lastActiveAt ? `Active ${timeAgo(u.lastActiveAt)}` : 'Offline'}</p>
      </div>
      <Link to="/messages" className="btn-ghost p-2" title="Message"><MessageCircle size={15} /></Link>
      <button className="btn-ghost p-2 text-slate-500 hover:text-rose-400" title="Remove friend" onClick={() => act.mutate({ path: `/friends/${u._id || u.id}`, method: 'delete' })}>
        <Ban size={15} />
      </button>
    </div>
  );
}

function UserCard({ user, online, actions, subtitle, onAdd, addBody }: { user: any; online?: boolean; actions?: React.ReactNode; subtitle?: string; onAdd?: (body?: any) => void; addBody?: any }) {
  return (
    <div className="card p-3 flex items-center gap-3">
      <Link to={`/u/${user.username}`} className="relative">
        <Avatar user={user} size={44} />
        {online && <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-neon-green border-2 border-ink-850" />}
      </Link>
      <div className="flex-1 min-w-0">
        <Link to={`/u/${user.username}`} className="font-semibold text-sm text-slate-100 hover:text-accent-soft truncate block">{user.displayName || user.username}</Link>
        <p className="text-xs text-slate-500 truncate">{subtitle || `@${user.username}`}</p>
      </div>
      {actions}
      {onAdd && !actions && (
        <button className="btn-secondary px-2.5 py-1 text-xs" onClick={() => onAdd(addBody)}>
          <UserPlus size={12} /> Add Friend
        </button>
      )}
    </div>
  );
}
