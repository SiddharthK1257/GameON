import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Undo2 } from 'lucide-react';
import { api, apiUrl, getErrorMessage, formatINR, formatDate } from '../lib/api';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { Order } from '../lib/types';

const STATUS_STYLES: Record<string, string> = {
  paid: 'bg-neon-green/15 text-neon-green',
  pending: 'bg-amber-400/15 text-amber-300',
  failed: 'bg-rose-500/15 text-rose-300',
  refunded: 'bg-slate-500/15 text-slate-400',
};

export default function OrdersPage() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['orders'],
    queryFn: () => api.get('/orders').then((r) => r.data),
  });

  if (isLoading) return <Loading label="Loading orders…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const orders: Order[] = data?.orders || [];

  if (!orders.length)
    return <EmptyState title="No orders yet" subtitle="Your purchase history will appear here." action={<Link to="/store" className="btn-primary">Browse Store</Link>} />;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Order History</h1>
      <div className="space-y-3">
        {orders.map((o) => <OrderCard key={o._id} order={o} />)}
      </div>
    </div>
  );
}

function OrderCard({ order }: { order: Order }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [showRefund, setShowRefund] = useState(false);
  const [reason, setReason] = useState('');

  const requestRefund = async () => {
    try {
      await api.post(`/orders/${order._id}/refund`, { reason: reason || undefined });
      toast('Refund requested — we will review it shortly', 'success');
      setShowRefund(false);
      qc.invalidateQueries({ queryKey: ['orders'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-mono text-sm text-slate-200">{order.orderNumber}</p>
          <p className="text-xs text-slate-500">{formatDate(order.createdAt)} · {order.payment.method || '—'} {order.payment.transactionId ? `· ${order.payment.transactionId}` : ''}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`chip ${STATUS_STYLES[order.status] || 'bg-ink-700 text-slate-400'}`}>{order.status}</span>
          <span className="font-bold">{formatINR(order.total)}</span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {order.items.map((i, idx) => (
          <span key={idx} className="chip bg-ink-700 text-slate-300">{i.title}</span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        {order.status === 'paid' && (
          <>
            <a href={apiUrl(`/orders/${order._id}/invoice`)} className="btn-ghost px-2 py-1" download>
              <Download size={12} /> Invoice
            </a>
            <button onClick={() => setShowRefund((v) => !v)} className="btn-ghost px-2 py-1 text-amber-300">
              <Undo2 size={12} /> Request refund
            </button>
          </>
        )}
        {order.status === 'failed' && (
          <Link to="/cart" className="btn-ghost px-2 py-1 text-accent-soft">Retry purchase</Link>
        )}
      </div>
      {showRefund && (
        <div className="mt-3 flex gap-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" className="input flex-1" />
          <button className="btn-primary" onClick={requestRefund}>Submit</button>
        </div>
      )}
    </div>
  );
}
