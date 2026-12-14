import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Users, Gamepad2, IndianRupee, ShoppingCart, ShieldAlert, Flag, TrendingUp,
  Ban, Trash2, Plus, Search, Check, X, Ticket, Tags, MessageSquare, Megaphone,
} from 'lucide-react';
import { api, getErrorMessage, formatINR, formatDate, timeAgo } from '../lib/api';
import { useToast } from '../App';
import { BADGE_STYLE } from '../components/news/AnnouncementPopup';
import { Loading, ErrorState, EmptyState, Avatar } from '../components/layout';
import type { Order, User, Game } from '../lib/types';

type ToastFn = (msg: string, kind?: 'success' | 'error' | 'info') => void;

type Tab = 'dashboard' | 'users' | 'games' | 'orders' | 'coupons' | 'announcements' | 'moderation' | 'refunds';

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: TrendingUp },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'orders', label: 'Orders', icon: ShoppingCart },
  { id: 'coupons', label: 'Coupons', icon: Ticket },
  { id: 'announcements', label: 'News', icon: Megaphone },
  { id: 'moderation', label: 'Moderation', icon: Flag },
  { id: 'refunds', label: 'Refunds', icon: ShieldAlert },
];

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const toast = useToast();
  const qc = useQueryClient();

  // dashboard
  const statsQ = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: () => api.get('/admin/stats').then((r) => r.data),
  });

  const wrap = (fn: () => Promise<unknown>, okMsg?: string) =>
    useMutation({
      mutationFn: fn,
      onSuccess: () => { if (okMsg) toast(okMsg, 'success'); qc.invalidateQueries({ queryKey: ['admin'] }); },
      onError: (e) => toast(getErrorMessage(e), 'error'),
    });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Admin Dashboard</h1>
      <div className="flex gap-1 overflow-x-auto border-b border-ink-700 mb-6">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium whitespace-nowrap rounded-t-lg transition-colors ${tab === t.id ? 'text-white border-b-2 border-accent bg-ink-850/50' : 'text-slate-500 hover:text-slate-300'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && <Dashboard stats={statsQ.data} loading={statsQ.isLoading} error={statsQ.error} retry={() => statsQ.refetch()} />}
      {tab === 'users' && <UsersTab toast={toast} />}
      {tab === 'games' && <GamesTab toast={toast} />}
      {tab === 'orders' && <OrdersTab toast={toast} />}
      {tab === 'coupons' && <CouponsTab toast={toast} />}
      {tab === 'announcements' && <AnnouncementsTab toast={toast} />}
      {tab === 'moderation' && <ModerationTab toast={toast} />}
      {tab === 'refunds' && <RefundsTab toast={toast} />}
    </div>
  );
}

// ---------- Dashboard ----------

function Dashboard({ stats, loading, error, retry }: { stats?: any; loading: boolean; error: unknown; retry: () => void }) {
  if (loading) return <Loading label="Loading statsâ€¦" />;
  if (error) return <ErrorState onRetry={retry} />;
  if (!stats) return null;
  const t = stats.totals;
  const cards = [
    { label: 'Total users', value: t.users, icon: Users, color: 'text-accent-soft' },
    { label: 'Active (30d)', value: t.activeUsers, icon: Users, color: 'text-neon-blue' },
    { label: 'Games listed', value: t.games, icon: Gamepad2, color: 'text-neon-green' },
    { label: 'Sales', value: t.sales, icon: ShoppingCart, color: 'text-white' },
    { label: 'Revenue', value: formatINR(t.revenue), icon: IndianRupee, color: 'text-neon-green' },
    { label: 'Pending refunds', value: t.pendingRefunds, icon: ShieldAlert, color: t.pendingRefunds > 0 ? 'text-amber-400' : 'text-slate-500' },
    { label: 'Open reports', value: t.openReports, icon: Flag, color: t.openReports > 0 ? 'text-rose-400' : 'text-slate-500' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <c.icon size={16} className={`${c.color} mb-2`} />
            <p className="font-display text-lg font-bold text-white truncate">{c.value}</p>
            <p className="text-[11px] text-slate-500">{c.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <section className="card p-5">
          <h3 className="font-semibold text-white mb-3">Popular games</h3>
          {(stats.popularGames || []).length === 0 ? <p className="text-sm text-slate-500">No sales yet.</p> : (
            <div className="space-y-2">
              {stats.popularGames.map((g: any, i: number) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <span className="text-slate-600 w-4">{i + 1}.</span>
                  <span className="flex-1 text-slate-200 truncate">{g.title || 'Unknown'}</span>
                  <span className="text-slate-500">{g.units} sold</span>
                  <span className="text-neon-green w-24 text-right">{formatINR(g.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card p-5">
          <h3 className="font-semibold text-white mb-3">Trending categories</h3>
          {(stats.trendingCategories || []).length === 0 ? <p className="text-sm text-slate-500">No sales yet.</p> : (
            <div className="space-y-2">
              {stats.trendingCategories.map((c: any, i: number) => (
                <div key={i} className="flex items-center gap-3 text-sm">
                  <span className="flex-1 text-slate-200 capitalize">{String(c._id).replace(/-/g, ' ')}</span>
                  <span className="text-slate-500">{c.units} sold</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card p-5">
        <h3 className="font-semibold text-white mb-3">Recent transactions</h3>
        {(stats.recentOrders || []).length === 0 ? <p className="text-sm text-slate-500">No orders yet.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-ink-700">
                <th className="py-2 pr-3">Order</th><th className="py-2 pr-3">User</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Total</th><th className="py-2">Status</th>
              </tr></thead>
              <tbody>
                {stats.recentOrders.map((o: Order & { user?: User }) => (
                  <tr key={o._id} className="border-b border-ink-800 last:border-0">
                    <td className="py-2 pr-3 font-mono text-xs text-slate-300">{o.orderNumber}</td>
                    <td className="py-2 pr-3">{(o.user as any)?.username || 'â€”'}</td>
                    <td className="py-2 pr-3 text-slate-500 text-xs">{formatDate(o.createdAt)}</td>
                    <td className="py-2 pr-3">{formatINR(o.total)}</td>
                    <td className="py-2"><StatusChip status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const map: Record<string, string> = {
    paid: 'bg-neon-green/15 text-neon-green',
    pending: 'bg-amber-500/15 text-amber-400',
    failed: 'bg-rose-500/15 text-rose-300',
    refunded: 'bg-slate-500/20 text-slate-300',
    open: 'bg-amber-500/15 text-amber-400',
    resolved: 'bg-neon-green/15 text-neon-green',
    dismissed: 'bg-slate-500/20 text-slate-400',
    approved: 'bg-neon-green/15 text-neon-green',
    rejected: 'bg-rose-500/15 text-rose-300',
    processed: 'bg-neon-blue/15 text-neon-blue',
  };
  return <span className={`chip text-[10px] ${map[status] || 'bg-ink-700 text-slate-400'}`}>{status}</span>;
}

// ---------- Users ----------

function UsersTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'users', search, page],
    queryFn: () => api.get('/admin/users', { params: { q: search, page, limit: 20 } }).then((r) => r.data),
  });

  const act = useMutation({
    mutationFn: ({ id, fn }: { id: string; fn: () => Promise<unknown> }) => fn(),
    onSuccess: () => { toast('Done', 'success'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const users: (User & { email?: string; banned?: boolean })[] = data?.users || [];

  return (
    <div className="space-y-4">
      <form className="flex gap-2 max-w-md" onSubmit={(e) => { e.preventDefault(); setSearch(q); setPage(1); }}>
        <input className="input" placeholder="Search by username, email or nameâ€¦" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn-secondary"><Search size={15} /></button>
      </form>
      {isLoading ? <Loading /> : error ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b border-ink-700">
              <th className="p-3">User</th><th className="p-3">Email</th><th className="p-3">Joined</th><th className="p-3">Role</th><th className="p-3">Status</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id || (u as any)._id} className="border-b border-ink-800 last:border-0">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <Avatar user={u} size={28} />
                      <a href={`/u/${u.username}`} className="hover:text-accent-soft">{u.displayName || u.username}</a>
                    </div>
                  </td>
                  <td className="p-3 text-slate-400 text-xs">{u.email}</td>
                  <td className="p-3 text-slate-500 text-xs">{formatDate(u.createdAt)}</td>
                  <td className="p-3">
                    <span className={`chip text-[10px] ${u.role === 'admin' ? 'bg-accent/20 text-accent-soft' : 'bg-ink-700 text-slate-400'}`}>{u.role}</span>
                  </td>
                  <td className="p-3">
                    <span className={`chip text-[10px] ${u.banned ? 'bg-rose-500/15 text-rose-300' : 'bg-neon-green/10 text-neon-green'}`}>{u.banned ? 'banned' : 'active'}</span>
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1 justify-end">
                      <button
                        className="btn-ghost p-1.5 text-amber-400"
                        title={u.banned ? 'Unban' : 'Ban user'}
                        onClick={() => act.mutate({ id: u.id, fn: () => api.put(`/admin/users/${u.id}/ban`, { banned: !u.banned }) })}
                      >
                        <Ban size={14} />
                      </button>
                      <button
                        className="btn-ghost p-1.5 text-accent-soft"
                        title={u.role === 'admin' ? 'Set role: user' : 'Set role: admin'}
                        onClick={() => act.mutate({ id: u.id, fn: () => api.put(`/admin/users/${u.id}/role`, { role: u.role === 'admin' ? 'user' : 'admin' }) })}
                      >
                        <ShieldAlert size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!users.length && <p className="p-6 text-sm text-slate-500 text-center">No users match "{search}".</p>}
          <Pagination page={page} pages={data?.pages || 1} onPage={setPage} />
        </div>
      )}
    </div>
  );
}

// ---------- Games ----------

const EMPTY_GAME = {
  title: '', shortDescription: '', description: '', coverUrl: '', price: 0, discountPercent: 0,
  isFree: false, developer: '', publisher: '', releaseDate: '', categorySlugs: [] as string[], tags: [] as string[], platforms: ['Windows'],
};

function GamesTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_GAME });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'games', search, page],
    queryFn: () => api.get('/admin/games', { params: { q: search, page, limit: 20 } }).then((r) => r.data),
  });

  const create = useMutation({
    mutationFn: () => api.post('/admin/games', form),
    onSuccess: () => { toast('Game added', 'success'); setShowForm(false); setForm({ ...EMPTY_GAME }); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.put(`/admin/games/${id}`, patch),
    onSuccess: () => { toast('Game updated', 'success'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const games: Game[] = data?.games || [];

  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap">
        <form className="flex gap-2 flex-1 max-w-md" onSubmit={(e) => { e.preventDefault(); setSearch(q); setPage(1); }}>
          <input className="input" placeholder="Search gamesâ€¦" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn-secondary"><Search size={15} /></button>
        </form>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}><Plus size={14} /> Add game</button>
      </div>

      {showForm && (
        <div className="card p-5 space-y-3">
          <h3 className="font-semibold text-white">New game</h3>
          <div className="grid md:grid-cols-2 gap-3">
            <div><label className="label">Title *</label><input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div><label className="label">Cover image URL</label><input className="input" value={form.coverUrl} onChange={(e) => setForm({ ...form, coverUrl: e.target.value })} placeholder="https://â€¦" /></div>
          </div>
          <div><label className="label">Short description</label><input className="input" value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} /></div>
          <div><label className="label">Full description</label><textarea className="input min-h-[80px]" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div><label className="label">Price (â‚¹)</label><input type="number" min={0} className="input" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} /></div>
            <div><label className="label">Discount %</label><input type="number" min={0} max={100} className="input" value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: Number(e.target.value) })} /></div>
            <div><label className="label">Developer</label><input className="input" value={form.developer} onChange={(e) => setForm({ ...form, developer: e.target.value })} /></div>
            <div><label className="label">Publisher</label><input className="input" value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} /></div>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            <div><label className="label">Categories (comma-separated slugs)</label><input className="input" value={form.categorySlugs.join(', ')} onChange={(e) => setForm({ ...form, categorySlugs: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} placeholder="action, rpg" /></div>
            <div><label className="label">Tags (comma-separated)</label><input className="input" value={form.tags.join(', ')} onChange={(e) => setForm({ ...form, tags: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} placeholder="open world, story rich" /></div>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" className="accent-[#8b5cf6]" checked={form.isFree} onChange={(e) => setForm({ ...form, isFree: e.target.checked })} /> Free to play
          </label>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={!form.title.trim() || create.isPending} onClick={() => create.mutate()}>Create game</button>
            <button className="btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </div>
      )}

      {isLoading ? <Loading /> : error ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b border-ink-700">
              <th className="p-3">Game</th><th className="p-3">Price</th><th className="p-3">Discount</th><th className="p-3">Flags</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {games.map((g) => (
                <tr key={g._id} className="border-b border-ink-800 last:border-0">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      {g.coverUrl && <img src={g.coverUrl} alt="" className="w-14 aspect-[16/9] rounded object-cover" loading="lazy" />}
                      <a href={`/games/${g.slug}`} className="hover:text-accent-soft">{g.title}</a>
                    </div>
                  </td>
                  <td className="p-3">{g.isFree ? <span className="text-neon-blue text-xs">Free</span> : formatINR(g.price)}</td>
                  <td className="p-3">
                    <input
                      type="number" min={0} max={100} defaultValue={g.discountPercent}
                      className="input w-16 py-1 text-xs"
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== g.discountPercent) update.mutate({ id: g._id, patch: { discountPercent: v } });
                      }}
                    />
                  </td>
                  <td className="p-3">
                    <div className="flex gap-1.5">
                      {(['featured', 'trending'] as const).map((flag) => (
                        <button key={flag}
                          className={`chip text-[10px] cursor-pointer ${g[flag] ? 'bg-accent/20 text-accent-soft' : 'bg-ink-700 text-slate-500'}`}
                          onClick={() => update.mutate({ id: g._id, patch: { [flag]: !g[flag] } })}
                        >{flag}</button>
                      ))}
                      {!g.isFree && (
                        <button
                          className={`chip text-[10px] cursor-pointer ${g.available !== false ? 'bg-neon-green/10 text-neon-green' : 'bg-rose-500/15 text-rose-300'}`}
                          onClick={() => update.mutate({ id: g._id, patch: { available: g.available === false } })}
                        >{g.available !== false ? 'listed' : 'delisted'}</button>
                      )}
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      className="btn-ghost p-1.5 text-rose-400"
                      title="Delist game"
                      onClick={() => { if (confirm(`Delist "${g.title}"? It will be hidden from the store.`)) update.mutate({ id: g._id, patch: { available: false } }); }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!games.length && <p className="p-6 text-sm text-slate-500 text-center">No games found.</p>}
          <Pagination page={page} pages={data?.pages || 1} onPage={setPage} />
        </div>
      )}
    </div>
  );
}

// ---------- Orders ----------

function OrdersTab({ toast }: { toast: ToastFn }) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'orders', status, page],
    queryFn: () => api.get('/admin/orders', { params: { status, page, limit: 20 } }).then((r) => r.data),
  });
  const orders: (Order & { user?: User })[] = data?.orders || [];

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 flex-wrap">
        {['', 'paid', 'pending', 'failed', 'refunded'].map((s) => (
          <button key={s || 'all'} onClick={() => { setStatus(s); setPage(1); }}
            className={`chip cursor-pointer ${status === s ? 'bg-accent/20 text-accent-soft' : 'bg-ink-700 text-slate-400'}`}>
            {s || 'all'}
          </button>
        ))}
      </div>
      {isLoading ? <Loading /> : error ? <ErrorState onRetry={() => refetch()} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500 border-b border-ink-700">
              <th className="p-3">Order</th><th className="p-3">User</th><th className="p-3">Items</th><th className="p-3">Date</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3">Txn</th>
            </tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o._id} className="border-b border-ink-800 last:border-0">
                  <td className="p-3 font-mono text-xs text-slate-300">{o.orderNumber}</td>
                  <td className="p-3 text-xs">{(o.user as any)?.username || 'â€”'}</td>
                  <td className="p-3 text-xs text-slate-400">{o.items?.map((i) => i.title).join(', ')}</td>
                  <td className="p-3 text-xs text-slate-500">{formatDate(o.createdAt)}</td>
                  <td className="p-3">{formatINR(o.total)}</td>
                  <td className="p-3"><StatusChip status={o.status} /></td>
                  <td className="p-3 font-mono text-[10px] text-slate-500">{o.payment?.transactionId || 'â€”'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orders.length && <p className="p-6 text-sm text-slate-500 text-center">No orders{status ? ` with status "${status}"` : ''}.</p>}
          <Pagination page={page} pages={data?.pages || 1} onPage={setPage} />
        </div>
      )}
    </div>
  );
}

// ---------- Coupons ----------

function CouponsTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'coupons'],
    queryFn: () => api.get('/admin/coupons').then((r) => r.data),
  });
  const [form, setForm] = useState({ code: '', type: 'percent', value: 10, minSubtotal: 0, maxDiscount: 0, description: '' });

  const create = useMutation({
    mutationFn: () => api.post('/admin/coupons', { ...form, minSubtotal: form.minSubtotal || undefined, maxDiscount: form.maxDiscount || undefined }),
    onSuccess: () => { toast('Coupon created', 'success'); setForm({ code: '', type: 'percent', value: 10, minSubtotal: 0, maxDiscount: 0, description: '' }); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const toggle = useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api.put(`/admin/coupons/${id}`, { active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/coupons/${id}`),
    onSuccess: () => { toast('Coupon deleted', 'info'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const coupons: any[] = data?.coupons || [];

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-3">
        <h3 className="font-semibold text-white">Create coupon</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div><label className="label">Code *</label><input className="input uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="SUMMER20" /></div>
          <div><label className="label">Type</label>
            <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="percent">percent</option><option value="flat">flat â‚¹</option>
            </select>
          </div>
          <div><label className="label">Value *</label><input type="number" min={1} className="input" value={form.value} onChange={(e) => setForm({ ...form, value: Number(e.target.value) })} /></div>
          <div><label className="label">Min subtotal â‚¹</label><input type="number" min={0} className="input" value={form.minSubtotal} onChange={(e) => setForm({ ...form, minSubtotal: Number(e.target.value) })} /></div>
          <div><label className="label">Max discount â‚¹</label><input type="number" min={0} className="input" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: Number(e.target.value) })} /></div>
        </div>
        <div><label className="label">Description</label><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
        <button className="btn-primary" disabled={!form.code.trim() || create.isPending} onClick={() => create.mutate()}><Plus size={14} /> Create</button>
      </div>

      {isLoading ? <Loading /> : error ? <ErrorState onRetry={() => refetch()} /> : coupons.length === 0 ? (
        <EmptyState title="No coupons yet" />
      ) : (
        <div className="space-y-2">
          {coupons.map((c) => (
            <div key={c._id} className="card p-3 flex items-center gap-3 flex-wrap">
              <span className="font-mono font-bold text-accent-soft">{c.code}</span>
              <span className="text-sm text-slate-300">{c.type === 'percent' ? `${c.value}% off` : `${formatINR(c.value)} off`}</span>
              {c.minSubtotal > 0 && <span className="text-xs text-slate-500">min {formatINR(c.minSubtotal)}</span>}
              {c.maxDiscount > 0 && <span className="text-xs text-slate-500">max {formatINR(c.maxDiscount)}</span>}
              <span className="text-xs text-slate-500 flex-1 truncate">{c.description}</span>
              <span className={`chip text-[10px] ${c.active !== false ? 'bg-neon-green/10 text-neon-green' : 'bg-ink-700 text-slate-500'}`}>{c.active !== false ? 'active' : 'inactive'}</span>
              <div className="flex gap-1">
                <button className="btn-ghost p-1.5" title={c.active !== false ? 'Deactivate' : 'Activate'} onClick={() => toggle.mutate({ id: c._id, active: c.active === false })}>
                  {c.active !== false ? <X size={14} /> : <Check size={14} />}
                </button>
                <button className="btn-ghost p-1.5 text-rose-400" title="Delete" onClick={() => { if (confirm(`Delete coupon ${c.code}?`)) remove.mutate(c._id); }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Announcements (GameON News) ----------

const BADGES = ['news', 'sale', 'feature', 'update', 'event', 'maintenance'] as const;

function AnnouncementsTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: () => api.get('/announcements/admin/all', { params: { limit: 100 } }).then((r) => r.data),
  });
  const empty = { title: '', body: '', badge: 'news', link: '', imageUrl: '', important: false, published: false };
  const [form, setForm] = useState<typeof empty & { startsAt?: string; endsAt?: string }>(empty);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'announcements'] });
    qc.invalidateQueries({ queryKey: ['announcements'] });
  };

  const create = useMutation({
    mutationFn: () => api.post('/announcements/admin', {
      ...form,
      startsAt: form.startsAt || undefined,
      endsAt: form.endsAt || undefined,
    }),
    onSuccess: () => { toast('Announcement created', 'success'); setForm(empty); invalidate(); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.put(`/announcements/admin/${id}`, patch),
    onSuccess: () => invalidate(),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/announcements/admin/${id}`),
    onSuccess: () => { toast('Announcement deleted', 'info'); invalidate(); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const announcements: any[] = data?.announcements || [];

  return (
    <div className="space-y-4">
      <div className="card p-5 space-y-3">
        <h3 className="font-semibold text-white">Create announcement</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2"><label className="label">Title *</label>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="GameON Winter Sale is Live!" /></div>
          <div><label className="label">Badge</label>
            <select className="input" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })}>
              {BADGES.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </div>
        </div>
        <div><label className="label">Body *</label>
          <textarea className="input min-h-20" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Tell players what's new…" /></div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2"><label className="label">Link (e.g. /store or /news)</label>
            <input className="input" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="/store" /></div>
          <div><label className="label">Image URL (optional)</label>
            <input className="input" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://…" /></div>
          <div><label className="label">Show as popup</label>
            <label className="flex items-center gap-2 mt-1 text-sm text-slate-300">
              <input type="checkbox" checked={form.important} onChange={(e) => setForm({ ...form, important: e.target.checked })} />
              Important (popup on open)
            </label>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label">Starts at (optional)</label>
            <input type="datetime-local" className="input" value={form.startsAt || ''} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></div>
          <div><label className="label">Ends at (optional)</label>
            <input type="datetime-local" className="input" value={form.endsAt || ''} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} /></div>
        </div>
        <button className="btn-primary" disabled={!form.title.trim() || !form.body.trim() || create.isPending} onClick={() => create.mutate()}>
          <Plus size={14} /> Create
        </button>
      </div>

      {isLoading ? <Loading /> : error ? <ErrorState onRetry={() => refetch()} /> : announcements.length === 0 ? (
        <EmptyState title="No announcements yet" />
      ) : (
        <div className="space-y-2">
          {announcements.map((a) => (
            <div key={a._id} className="card p-3 flex items-start gap-3 flex-wrap">
              <span className={`chip text-[10px] ${BADGE_STYLE[a.badge] || BADGE_STYLE.news}`}>{a.badge}</span>
              <div className="flex-1 min-w-52">
                <p className="text-sm font-semibold text-slate-100">{a.title}</p>
                <p className="text-xs text-slate-500 line-clamp-1">{a.body}</p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {a.published ? `Published ${timeAgo(a.publishedAt || a.createdAt)}` : 'Draft'}
                  {a.important ? ' · popup' : ''}
                  {a.startsAt ? ` · from ${formatDate(a.startsAt)}` : ''}
                  {a.endsAt ? ` · until ${formatDate(a.endsAt)}` : ''}
                </p>
              </div>
              <span className={`chip text-[10px] ${a.published ? 'bg-neon-green/10 text-neon-green' : 'bg-ink-700 text-slate-500'}`}>
                {a.published ? 'live' : 'draft'}
              </span>
              <div className="flex gap-1">
                <button
                  className="btn-ghost p-1.5" title={a.published ? 'Unpublish' : 'Publish'}
                  onClick={() => update.mutate({ id: a._id, patch: { published: !a.published } })}
                >
                  {a.published ? <X size={14} /> : <Check size={14} />}
                </button>
                <button
                  className="btn-ghost p-1.5" title={a.important ? 'Remove from popup' : 'Show as popup'}
                  onClick={() => update.mutate({ id: a._id, patch: { important: !a.important } })}
                >
                  <Megaphone size={14} />
                </button>
                <button className="btn-ghost p-1.5 text-rose-400" title="Delete"
                  onClick={() => { if (confirm(`Delete announcement "${a.title}"?`)) remove.mutate(a._id); }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Moderation ----------

function ModerationTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const reportsQ = useQuery({
    queryKey: ['admin', 'reports'],
    queryFn: () => api.get('/admin/reports', { params: { status: 'open' } }).then((r) => r.data.reports as any[]),
  });
  const reviewsQ = useQuery({
    queryKey: ['admin', 'flagged-reviews'],
    queryFn: () => api.get('/admin/reviews/flagged').then((r) => r.data.reviews as any[]),
  });

  const resolve = useMutation({
    mutationFn: ({ id, action, status }: { id: string; action: string; status: string }) => api.put(`/admin/reports/${id}`, { action, status }),
    onSuccess: () => { toast('Report handled', 'success'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const deleteReview = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/reviews/${id}`),
    onSuccess: () => { toast('Review deleted', 'info'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (reportsQ.isLoading || reviewsQ.isLoading) return <Loading />;
  if (reportsQ.error) return <ErrorState onRetry={() => reportsQ.refetch()} />;

  const reports = reportsQ.data || [];
  const flagged = reviewsQ.data || [];

  return (
    <div className="space-y-6">
      <section>
        <h3 className="font-semibold text-white mb-3 flex items-center gap-1.5"><Flag size={15} className="text-rose-400" /> Open reports ({reports.length})</h3>
        {reports.length === 0 ? <p className="text-sm text-slate-500">Queue is clear. ðŸŽ‰</p> : (
          <div className="space-y-2">
            {reports.map((r) => (
              <div key={r._id} className="card p-4">
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  <span className="chip bg-ink-700 text-slate-300 text-[10px]">{r.targetType}</span>
                  <span className="text-slate-200 capitalize">{r.reason}</span>
                  <span className="text-xs text-slate-500">reported by @{r.reporter?.username} Â· {timeAgo(r.createdAt)}</span>
                </div>
                {r.details && <p className="text-xs text-slate-400 mt-1.5">"{r.details}"</p>}
                <div className="mt-3 flex gap-2">
                  <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => resolve.mutate({ id: r._id, action: 'delete-target', status: 'resolved' })}>
                    <Trash2 size={12} /> Delete content
                  </button>
                  <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => resolve.mutate({ id: r._id, action: 'dismiss', status: 'dismissed' })}>
                    <X size={12} /> Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="font-semibold text-white mb-3 flex items-center gap-1.5"><MessageSquare size={15} className="text-amber-400" /> Flagged reviews ({flagged.length})</h3>
        {flagged.length === 0 ? <p className="text-sm text-slate-500">No flagged reviews.</p> : (
          <div className="space-y-2">
            {flagged.map((r) => (
              <div key={r._id} className="card p-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-slate-200">@{r.user?.username}</span>
                  <span className="text-xs text-slate-500">on {r.game?.title}</span>
                  <span className="text-amber-400 text-xs ml-auto">{'â˜…'.repeat(r.rating)}</span>
                </div>
                <p className="text-sm text-slate-300 mt-1.5">{r.body}</p>
                <button className="btn-danger px-3 py-1.5 text-xs mt-3" onClick={() => deleteReview.mutate(r._id)}>
                  <Trash2 size={12} /> Delete review
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ---------- Refunds ----------

function RefundsTab({ toast }: { toast: ToastFn }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['admin', 'refunds'],
    queryFn: () => api.get('/admin/refunds').then((r) => r.data.refunds as any[]),
  });
  const act = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => api.put(`/admin/refunds/${id}`, { status }),
    onSuccess: () => { toast('Refund updated', 'success'); qc.invalidateQueries({ queryKey: ['admin'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const refunds = data || [];

  return refunds.length === 0 ? (
    <EmptyState title="No refund requests" subtitle="When customers request refunds they'll appear here." />
  ) : (
    <div className="space-y-2">
      {refunds.map((r) => (
        <div key={r._id} className="card p-4 flex items-center gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <p className="text-sm">
              <span className="font-mono text-xs text-slate-300">{r.order?.orderNumber}</span>
              <span className="text-slate-500"> Â· </span>
              <span className="text-slate-200">{formatINR(r.amount)}</span>
              <span className="text-slate-500"> Â· @{r.user?.username} Â· {timeAgo(r.createdAt)}</span>
            </p>
            {r.reason && <p className="text-xs text-slate-500 mt-0.5">Reason: {r.reason}</p>}
          </div>
          <StatusChip status={r.status} />
          {r.status === 'pending' && (
            <div className="flex gap-2">
              <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => act.mutate({ id: r._id, status: 'processed' })}>
                <Check size={12} /> Approve & process
              </button>
              <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => act.mutate({ id: r._id, status: 'rejected' })}>
                <X size={12} /> Reject
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ---------- shared ----------

function Pagination({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex justify-between items-center p-3 border-t border-ink-800 text-xs text-slate-500">
      <span>Page {page} of {pages}</span>
      <div className="flex gap-2">
        <button className="btn-secondary px-2.5 py-1" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
        <button className="btn-secondary px-2.5 py-1" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}
