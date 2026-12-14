import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Trash2, Settings2 } from 'lucide-react';
import { api, getErrorMessage, timeAgo } from '../lib/api';
import { getSocket } from '../lib/socket';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { Notification } from '../lib/types';

const TYPE_ICONS: Record<string, string> = {
  'friend-request': '👥',
  'friend-accepted': '🤝',
  message: '💬',
  price: '🏷️',
  purchase: '🛒',
  payment: '💳',
  comment: '👍',
  reply: '↩️',
  community: '📣',
  security: '🔒',
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [showPrefs, setShowPrefs] = useState(false);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['notifications', 'list', page],
    queryFn: () => api.get('/notifications', { params: { page, limit: 15 } }).then((r) => r.data),
  });

  // live updates
  useEffect(() => {
    const s = getSocket();
    const onNew = () => qc.invalidateQueries({ queryKey: ['notifications'] });
    s.on('notification:new', onNew);
    return () => { s.off('notification:new', onNew); };
  }, [qc]);

  const markRead = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
  const markAll = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notifications'] }); toast('All marked as read', 'success'); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/notifications/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  if (isLoading) return <Loading label="Loading notifications…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const list: Notification[] = data?.notifications || [];
  const unread: number = data?.unreadCount || 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 animate-fadeUp">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2"><Bell size={22} /> Notifications</h1>
          {unread > 0 && <p className="text-sm text-accent-soft">{unread} unread</p>}
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost text-xs" onClick={() => setShowPrefs((v) => !v)}><Settings2 size={14} /> Preferences</button>
          <button className="btn-secondary text-xs" onClick={() => markAll.mutate()} disabled={!unread}>
            <CheckCheck size={14} /> Mark all read
          </button>
        </div>
      </div>

      {showPrefs && <NotificationPrefs onDone={() => setShowPrefs(false)} />}

      {list.length === 0 ? (
        <EmptyState title="All caught up" subtitle="Notifications about friends, prices, purchases and community will land here." />
      ) : (
        <div className="space-y-2">
          {list.map((n) => (
            <div key={n._id} className={`card p-3.5 flex items-start gap-3 ${!n.read ? 'border-accent/40 bg-accent/5' : ''}`}>
              <span className="text-lg leading-none mt-0.5">{TYPE_ICONS[n.type] || '🔔'}</span>
              <button
                className="flex-1 text-left min-w-0"
                onClick={() => {
                  if (!n.read) markRead.mutate(n._id);
                  if (n.link) navigate(n.link);
                }}
              >
                <p className={`text-sm ${!n.read ? 'font-semibold text-white' : 'text-slate-300'}`}>{n.title}</p>
                <p className="text-xs text-slate-500 mt-0.5">{n.body}</p>
                <p className="text-[10px] text-slate-600 mt-1">{timeAgo(n.createdAt)}</p>
              </button>
              <button onClick={() => remove.mutate(n._id)} className="p-1.5 text-slate-600 hover:text-rose-400" title="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {(data?.pages || 1) > 1 && (
            <div className="flex justify-center gap-2 pt-2">
              <button className="btn-secondary px-3 py-1.5 text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
              <span className="px-3 py-1.5 text-xs text-slate-500">Page {page} of {data.pages}</span>
              <button className="btn-secondary px-3 py-1.5 text-xs" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NotificationPrefs({ onDone }: { onDone: () => void }) {
  const { user, setUser } = useAuthSafe();
  const qc = useQueryClient();
  const toast = useToast();
  if (!user) return null;
  const prefs = user.notificationPrefs || {};

  const toggle = async (key: string) => {
    try {
      const { data } = await api.put('/notifications/preferences', { ...prefs, [key]: !prefs[key] });
      setUser({ ...user, notificationPrefs: data.notificationPrefs });
      qc.setQueryData(['me'], (u: any) => u && { ...u, notificationPrefs: data.notificationPrefs });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  const LABELS: Record<string, string> = {
    priceDrops: 'Wishlist price drops',
    newReleases: 'New releases & discounts',
    friendRequests: 'Friend requests',
    messages: 'New messages',
    community: 'Community activity',
    purchases: 'Purchases & payments',
  };

  return (
    <div className="card p-4 mb-4">
      <h3 className="font-semibold text-sm mb-3">Notification preferences</h3>
      <div className="grid sm:grid-cols-2 gap-2">
        {Object.keys(LABELS).map((k) => (
          <label key={k} className="flex items-center justify-between rounded-lg bg-ink-800 px-3 py-2 text-sm cursor-pointer">
            <span className="text-slate-300">{LABELS[k]}</span>
            <input type="checkbox" checked={!!prefs[k]} onChange={() => toggle(k)} className="accent-violet-500" />
          </label>
        ))}
      </div>
      <button className="btn-secondary text-xs mt-3" onClick={onDone}>Done</button>
    </div>
  );
}

// small helper so prefs can read+set the auth user without prop drilling
function useAuthSafe() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { useAuth } = require('../lib/auth');
  return useAuth();
}

import { useAuth } from '../lib/auth';
function useAuthReal() {
  return useAuth();
}
