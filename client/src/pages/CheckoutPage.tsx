import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Smartphone, Landmark, Wallet, ShieldCheck } from 'lucide-react';
import { api, getErrorMessage, formatINR } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { CartSummary } from '../lib/types';

const METHODS = [
  { id: 'card', label: 'Card (Demo)', icon: CreditCard, hint: 'Any details — simulated gateway' },
  { id: 'upi', label: 'UPI', icon: Smartphone, hint: 'Simulated UPI collect' },
  { id: 'netbanking', label: 'Net Banking', icon: Landmark, hint: 'Simulated bank page' },
  { id: 'wallet', label: 'Wallet', icon: Wallet, hint: 'Simulated wallet debit' },
];

export default function CheckoutPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['cart'],
    queryFn: () => api.get('/cart').then((r) => r.data),
  });
  const cart: CartSummary | undefined = data;

  const [step, setStep] = useState(1);
  const [method, setMethod] = useState('card');
  const [busy, setBusy] = useState(false);
  const [failMode, setFailMode] = useState(false); // lets the user exercise the failed-payment path
  const [billing, setBilling] = useState({
    fullName: user?.displayName || '',
    email: user?.email || '',
    address: '',
    city: '',
    state: '',
    country: 'India',
    pincode: '',
  });

  if (isLoading) return <Loading label="Preparing checkout…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  if (!cart?.items.length)
    return <EmptyState title="Nothing to check out" subtitle="Your cart is empty." action={<Link to="/store" className="btn-primary">Browse Store</Link>} />;

  const createAndPay = async () => {
    setBusy(true);
    try {
      // Step 1: create order
      const { data: created } = await api.post('/orders/create', { billing });
      const orderId = created.order.id;

      // Step 2: process payment (demo gateway — outcome can be forced to fail)
      let payRes;
      try {
        payRes = await api.post(`/orders/${orderId}/pay`, { method, outcome: failMode ? 'fail' : 'success' });
      } catch (payErr: any) {
        // failed payment path
        toast(getErrorMessage(payErr) || 'Payment failed', 'error');
        qc.invalidateQueries({ queryKey: ['cart'] });
        navigate(`/orders/success/${orderId}?status=failed`);
        return;
      }

      // Step 3: server-side verification + ownership grant
      const { data: confirmed } = await api.post(`/orders/${orderId}/confirm`, { signature: payRes.data.signature });
      toast(confirmed.message || 'Payment verified', 'success');
      qc.invalidateQueries({ queryKey: ['cart'] });
      qc.invalidateQueries({ queryKey: ['library'] });
      navigate(`/orders/success/${orderId}?status=paid`);
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Checkout</h1>

      {/* step indicator */}
      <div className="flex items-center gap-2 mb-8 text-xs">
        {['Review', 'Billing', 'Payment', 'Confirm'].map((s, i) => (
          <div key={s} className="flex items-center gap-2">
            <span className={`w-6 h-6 rounded-full grid place-items-center font-bold ${step > i ? 'bg-accent text-white' : 'bg-ink-700 text-slate-500'}`}>
              {step > i + 1 ? '✓' : i + 1}
            </span>
            <span className={step > i ? 'text-white' : 'text-slate-500'}>{s}</span>
            {i < 3 && <span className="w-6 h-px bg-ink-600" />}
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-4">
          {step === 1 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">Review your order</h3>
              <div className="space-y-2">
                {cart.items.map((i) => (
                  <div key={i.gameId} className="flex items-center justify-between text-sm py-1.5 border-b border-ink-800 last:border-0">
                    <span className="text-slate-200">{i.title} <span className="text-slate-500">· {i.edition}</span></span>
                    <span>{formatINR(i.unitPrice)}</span>
                  </div>
                ))}
              </div>
              <button className="btn-primary mt-4" onClick={() => setStep(2)}>Continue to Billing</button>
            </div>
          )}

          {step === 2 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">Billing information</h3>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="label">Full name</label>
                  <input required value={billing.fullName} onChange={(e) => setBilling({ ...billing, fullName: e.target.value })} className="input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Email</label>
                  <input required type="email" value={billing.email} onChange={(e) => setBilling({ ...billing, email: e.target.value })} className="input" />
                </div>
                <div className="sm:col-span-2">
                  <label className="label">Address</label>
                  <input required value={billing.address} onChange={(e) => setBilling({ ...billing, address: e.target.value })} className="input" />
                </div>
                <div>
                  <label className="label">City</label>
                  <input value={billing.city} onChange={(e) => setBilling({ ...billing, city: e.target.value })} className="input" />
                </div>
                <div>
                  <label className="label">State</label>
                  <input value={billing.state} onChange={(e) => setBilling({ ...billing, state: e.target.value })} className="input" />
                </div>
                <div>
                  <label className="label">Country</label>
                  <input required value={billing.country} onChange={(e) => setBilling({ ...billing, country: e.target.value })} className="input" />
                </div>
                <div>
                  <label className="label">PIN code</label>
                  <input value={billing.pincode} onChange={(e) => setBilling({ ...billing, pincode: e.target.value })} className="input" />
                </div>
              </div>
              <div className="flex gap-2 mt-4">
                <button className="btn-secondary" onClick={() => setStep(1)}>Back</button>
                <button
                  className="btn-primary"
                  disabled={!billing.fullName || !billing.email || !billing.address || !billing.country}
                  onClick={() => setStep(3)}
                >
                  Continue to Payment
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">Payment method</h3>
              <div className="space-y-2">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMethod(m.id)}
                    className={`w-full flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                      method === m.id ? 'border-accent bg-accent/10' : 'border-ink-600 hover:border-ink-600/80 bg-ink-800'
                    }`}
                  >
                    <m.icon size={20} className={method === m.id ? 'text-accent-soft' : 'text-slate-400'} />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-100">{m.label}</p>
                      <p className="text-xs text-slate-500">{m.hint}</p>
                    </div>
                    {method === m.id && <span className="w-2 h-2 rounded-full bg-accent" />}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 mt-4 text-xs text-slate-400">
                <input type="checkbox" checked={failMode} onChange={(e) => setFailMode(e.target.checked)} className="accent-rose-500" />
                Simulate a failed payment (to test the failure flow)
              </label>
              <div className="flex gap-2 mt-4">
                <button className="btn-secondary" onClick={() => setStep(2)}>Back</button>
                <button className="btn-primary" onClick={() => setStep(4)}>Review & Confirm</button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="card p-5">
              <h3 className="font-semibold mb-3">Confirm purchase</h3>
              <dl className="text-sm space-y-1.5">
                <div className="flex justify-between"><dt className="text-slate-400">Items</dt><dd>{cart.count}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Total</dt><dd className="font-bold text-lg">{formatINR(cart.total)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Method</dt><dd className="capitalize">{method}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Billed to</dt><dd>{billing.fullName}</dd></div>
              </dl>
              <div className="flex gap-2 mt-4">
                <button className="btn-secondary" onClick={() => setStep(3)} disabled={busy}>Back</button>
                <button className="btn-primary flex-1" onClick={createAndPay} disabled={busy}>
                  {busy ? 'Processing…' : `Pay ${formatINR(cart.total)}`}
                </button>
              </div>
              <p className="mt-3 text-[11px] text-slate-500 flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-neon-green" />
                Payments are verified server-side before games are added to your library.
              </p>
            </div>
          )}
        </div>

        <div className="card p-5 self-start lg:sticky lg:top-20">
          <h3 className="font-semibold mb-4">Order summary</h3>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between"><dt className="text-slate-400">Subtotal</dt><dd>{formatINR(cart.subtotal)}</dd></div>
            {cart.itemDiscount > 0 && <div className="flex justify-between text-neon-green"><dt>Discounts</dt><dd>-{formatINR(cart.itemDiscount)}</dd></div>}
            {cart.couponDiscount > 0 && <div className="flex justify-between text-neon-green"><dt>Coupon {cart.coupon?.code}</dt><dd>-{formatINR(cart.couponDiscount)}</dd></div>}
            <hr className="border-ink-700" />
            <div className="flex justify-between text-lg font-bold"><dt>Total</dt><dd>{formatINR(cart.total)}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}
