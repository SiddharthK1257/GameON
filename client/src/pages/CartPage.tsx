import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2, Ticket } from 'lucide-react';
import { api, getErrorMessage, formatINR } from '../lib/api';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { CartSummary } from '../lib/types';

export default function CartPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['cart'],
    queryFn: () => api.get('/cart').then((r) => r.data),
  });

  const remove = useMutation({
    mutationFn: (gameId: string) => api.delete(`/cart/${gameId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cart'] }),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const applyCoupon = useMutation({
    mutationFn: (code: string) => api.post('/cart/coupon', { code }),
    onSuccess: (res) => {
      toast(res.data.message || 'Coupon applied', res.data.coupon?.error ? 'error' : 'success');
      qc.invalidateQueries({ queryKey: ['cart'] });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const removeCoupon = useMutation({
    mutationFn: () => api.delete('/cart/coupon'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cart'] }),
  });

  if (isLoading) return <Loading label="Loading cart…" />;
  if (error) return <ErrorState message={getErrorMessage(error)} onRetry={() => refetch()} />;
  const cart: CartSummary = data;

  if (!cart.items.length)
    return (
      <EmptyState
        title="Your cart is empty"
        subtitle="Browse the store and add some games."
        action={<Link to="/store" className="btn-primary">Browse Store</Link>}
      />
    );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Your Cart ({cart.count})</h1>
      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-3">
          {cart.items.map((i) => (
            <div key={i.gameId} className="card p-3 flex items-center gap-3">
              <Link to={`/games/${i.slug}`} className="w-20 sm:w-28 aspect-[16/9] rounded-lg overflow-hidden bg-ink-800 shrink-0">
                {i.coverUrl && <img src={i.coverUrl} alt={i.title} className="w-full h-full object-cover" />}
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={`/games/${i.slug}`} className="font-semibold text-sm text-slate-100 hover:text-accent-soft">{i.title}</Link>
                <p className="text-xs text-slate-500">{i.edition}</p>
                {i.discountPercent > 0 && <span className="chip bg-neon-green/15 text-neon-green text-[10px] mt-1">-{i.discountPercent}%</span>}
              </div>
              <div className="text-right">
                <p className="font-semibold text-sm">{formatINR(i.unitPrice)}</p>
                {i.unitPrice < i.originalPrice && <p className="text-xs text-slate-500 line-through">{formatINR(i.originalPrice)}</p>}
              </div>
              <button onClick={() => remove.mutate(i.gameId)} className="p-2 text-slate-500 hover:text-rose-400" title="Remove">
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>

        <div className="card p-5 self-start lg:sticky lg:top-20">
          <h3 className="font-semibold mb-4 flex items-center gap-2"><Ticket size={16} className="text-accent" /> Summary</h3>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between"><dt className="text-slate-400">Subtotal</dt><dd>{formatINR(cart.subtotal)}</dd></div>
            {cart.itemDiscount > 0 && <div className="flex justify-between text-neon-green"><dt>Item discounts</dt><dd>-{formatINR(cart.itemDiscount)}</dd></div>}
            {cart.couponDiscount > 0 && (
              <div className="flex justify-between text-neon-green">
                <dt>Coupon {cart.coupon?.code}</dt><dd>-{formatINR(cart.couponDiscount)}</dd>
              </div>
            )}
            {cart.coupon?.error && <p className="text-xs text-amber-400">{cart.coupon.error}</p>}
            <hr className="border-ink-700" />
            <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{formatINR(cart.total)}</dd></div>
          </dl>

          <div className="mt-4">
            {cart.coupon && !cart.coupon.error ? (
              <div className="flex items-center justify-between rounded-lg bg-accent/10 border border-accent/30 px-3 py-2 text-sm">
                <span className="text-accent-soft font-semibold">{cart.coupon.code}</span>
                <button onClick={() => removeCoupon.mutate()} className="text-xs text-slate-400 hover:text-rose-400">Remove</button>
              </div>
            ) : (
              <CouponForm onApply={(code) => applyCoupon.mutate(code)} busy={applyCoupon.isPending} />
            )}
          </div>

          <Link to="/checkout" className="btn-primary w-full mt-4">Proceed to Checkout</Link>
          <p className="mt-2 text-[11px] text-slate-600 text-center">Games already in your library are automatically excluded at checkout.</p>
        </div>
      </div>
    </div>
  );
}

function CouponForm({ onApply, busy }: { onApply: (code: string) => void; busy: boolean }) {
  const [code, setCode] = useState('');
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); if (code.trim()) onApply(code.trim()); }}
      className="flex gap-2"
    >
      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="input flex-1" />
      <button className="btn-secondary" disabled={busy}>{busy ? '…' : 'Apply'}</button>
    </form>
  );
}
