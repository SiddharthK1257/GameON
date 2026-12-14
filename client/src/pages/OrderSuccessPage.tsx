import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, XCircle, Download, Gamepad2 } from 'lucide-react';
import { api, apiUrl, formatINR, formatDate } from '../lib/api';
import { Loading, ErrorState } from '../components/layout';
import type { Order } from '../lib/types';

export default function OrderSuccessPage() {
  const { id } = useParams<{ id: string }>();
  const [sp] = useSearchParams();
  const failed = sp.get('status') === 'failed';
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['order', id],
    queryFn: () => api.get(`/orders/${id}`).then((r) => r.data),
  });

  if (isLoading) return <Loading label="Loading order…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const order: Order = data.order;

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 animate-fadeUp">
      <div className="card p-8 text-center">
        {failed || order.status === 'failed' ? (
          <>
            <XCircle className="mx-auto text-rose-400 mb-3" size={52} />
            <h1 className="font-display text-2xl font-bold text-white">Payment failed</h1>
            <p className="text-sm text-slate-500 mt-2">
              {order.payment.failureReason || 'Your payment could not be processed. You have not been charged.'}
            </p>
            <div className="flex gap-2 justify-center mt-6">
              <Link to="/cart" className="btn-primary">Try Again</Link>
              <Link to="/orders" className="btn-secondary">Order History</Link>
            </div>
          </>
        ) : (
          <>
            <CheckCircle2 className="mx-auto text-neon-green mb-3" size={52} />
            <h1 className="font-display text-2xl font-bold text-white">Order complete!</h1>
            <p className="text-sm text-slate-500 mt-2">
              {order.items.length} game{order.items.length > 1 ? 's' : ''} added to your library.
            </p>
            <div className="mt-6 text-sm text-left card bg-ink-800 p-4 space-y-1.5">
              <div className="flex justify-between"><span className="text-slate-500">Order</span><span className="font-mono text-slate-200">{order.orderNumber}</span></div>
              {order.invoiceNumber && <div className="flex justify-between"><span className="text-slate-500">Invoice</span><span className="font-mono text-slate-200">{order.invoiceNumber}</span></div>}
              <div className="flex justify-between"><span className="text-slate-500">Date</span><span>{formatDate(order.createdAt)}</span></div>
              {order.payment.transactionId && <div className="flex justify-between"><span className="text-slate-500">Transaction</span><span className="font-mono">{order.payment.transactionId}</span></div>}
              <div className="flex justify-between"><span className="text-slate-500">Total paid</span><span className="font-bold">{formatINR(order.total)}</span></div>
            </div>
            <div className="mt-5 space-y-1.5 text-left">
              {order.items.map((i, idx) => (
                <div key={idx} className="flex items-center gap-2 text-sm">
                  <Gamepad2 size={14} className="text-accent" />
                  <span className="text-slate-300">{i.title}</span>
                  <span className="text-slate-600">· {i.edition}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-center mt-6">
              <Link to="/library" className="btn-primary">Go to Library</Link>
              {order.status === 'paid' && (
                <a href={apiUrl(`/orders/${order._id}/invoice`)} className="btn-secondary" download>
                  <Download size={14} /> Invoice
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
