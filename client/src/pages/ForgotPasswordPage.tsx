import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, getErrorMessage } from '../lib/api';
import { useToast } from '../App';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/auth/password-reset', { email });
      setSent(true);
      if (data.resetUrl) {
        // demo mode: server returns the reset link directly
        toast('Reset link generated (demo mode)', 'success');
        window.location.href = data.resetUrl;
      }
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[60vh] grid place-items-center px-4 py-12 animate-fadeUp">
      <div className="w-full max-w-sm card p-6">
        <h1 className="font-display text-xl font-bold text-white mb-1">Reset your password</h1>
        <p className="text-sm text-slate-500 mb-4">Enter your account email and we'll send reset instructions.</p>
        {sent ? (
          <p className="text-sm text-neon-green bg-neon-green/10 rounded-lg px-3 py-2">If that email exists, a reset link has been sent.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@example.com" />
            </div>
            <button className="btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Send Reset Link'}</button>
            <p className="text-center text-sm text-slate-500"><Link to="/login" className="text-accent-soft hover:underline">Back to sign in</Link></p>
          </form>
        )}
      </div>
    </div>
  );
}
