import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { api, getErrorMessage } from '../lib/api';
import { useToast } from '../App';
import { Gamepad2 } from 'lucide-react';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const setUser = useAuth((s) => s.setUser);
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/login', { email, password });
      setUser(data.user);
      toast(`Welcome back, ${data.user.displayName || data.user.username}!`, 'success');
      navigate((location.state as any)?.from || '/');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[70vh] grid place-items-center px-4 py-12 animate-fadeUp">
      <div className="w-full max-w-sm">
        <div className="text-center mb-6">
          <Gamepad2 className="mx-auto text-accent mb-2" size={36} />
          <h1 className="font-display text-2xl font-bold text-white">Welcome back</h1>
          <p className="text-sm text-slate-500 mt-1">Sign in to your GameON account</p>
        </div>
        <form onSubmit={submit} className="card p-6 space-y-4">
          {error && <p className="text-sm text-rose-400 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>}
          <div>
            <label className="label">Email</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@example.com" />
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="input" placeholder="••••••••" />
          </div>
          <div className="flex justify-end">
            <Link to="/forgot-password" className="text-xs text-accent-soft hover:underline">Forgot password?</Link>
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
          <p className="text-center text-sm text-slate-500">
            New to GameON? <Link to="/register" className="text-accent-soft hover:underline">Create an account</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
