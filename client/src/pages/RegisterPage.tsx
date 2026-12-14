import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { api, getErrorMessage } from '../lib/api';
import { useToast } from '../App';
import { Gamepad2 } from 'lucide-react';

export default function RegisterPage() {
  const [form, setForm] = useState({ username: '', email: '', password: '', confirm: '', displayName: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const setUser = useAuth((s) => s.setUser);
  const navigate = useNavigate();
  const toast = useToast();

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setError('Passwords do not match');
    if (form.password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post('/auth/register', {
        username: form.username,
        email: form.email,
        password: form.password,
        displayName: form.displayName || form.username,
      });
      setUser(data.user);
      toast('Account created — welcome to GameON!', 'success');
      navigate('/');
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
          <h1 className="font-display text-2xl font-bold text-white">Create your account</h1>
          <p className="text-sm text-slate-500 mt-1">Join the GameON community</p>
        </div>
        <form onSubmit={submit} className="card p-6 space-y-4">
          {error && <p className="text-sm text-rose-400 bg-rose-500/10 rounded-lg px-3 py-2">{error}</p>}
          <div>
            <label className="label">Username</label>
            <input required value={form.username} onChange={set('username')} className="input" placeholder="lowercase_letters_only" pattern="[a-zA-Z0-9_]{3,20}" />
          </div>
          <div>
            <label className="label">Display name</label>
            <input value={form.displayName} onChange={set('displayName')} className="input" placeholder="How should we call you?" />
          </div>
          <div>
            <label className="label">Email</label>
            <input type="email" required value={form.email} onChange={set('email')} className="input" placeholder="you@example.com" />
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" required minLength={8} value={form.password} onChange={set('password')} className="input" placeholder="8+ characters" />
          </div>
          <div>
            <label className="label">Confirm password</label>
            <input type="password" required value={form.confirm} onChange={set('confirm')} className="input" placeholder="Repeat password" />
          </div>
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Sign Up'}</button>
          <p className="text-center text-sm text-slate-500">
            Already have an account? <Link to="/login" className="text-accent-soft hover:underline">Sign in</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
