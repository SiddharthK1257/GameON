import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, getErrorMessage } from '../lib/api';
import { Loading } from '../components/layout';
import { CheckCircle2, XCircle } from 'lucide-react';

export default function VerifyEmailPage() {
  const [sp] = useSearchParams();
  const token = sp.get('token');
  const [state, setState] = useState<'loading' | 'ok' | 'error' | 'noToken'>('noToken');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!token) return;
    setState('loading');
    api.post('/auth/verify-email', { token })
      .then(() => setState('ok'))
      .catch((e) => { setState('error'); setMsg(getErrorMessage(e)); });
  }, [token]);

  return (
    <div className="min-h-[60vh] grid place-items-center px-4 py-12">
      {state === 'loading' && <Loading label="Verifying your email…" />}
      {state === 'ok' && (
        <div className="text-center">
          <CheckCircle2 className="mx-auto text-neon-green mb-3" size={48} />
          <h1 className="font-display text-xl font-bold text-white mb-2">Email verified</h1>
          <p className="text-sm text-slate-500 mb-4">Your account is fully activated.</p>
          <Link to="/" className="btn-primary">Go Home</Link>
        </div>
      )}
      {state === 'error' && (
        <div className="text-center">
          <XCircle className="mx-auto text-rose-400 mb-3" size={48} />
          <h1 className="font-display text-xl font-bold text-white mb-2">Verification failed</h1>
          <p className="text-sm text-slate-500 mb-4">{msg}</p>
          <Link to="/" className="btn-secondary">Go Home</Link>
        </div>
      )}
      {state === 'noToken' && (
        <div className="text-center">
          <h1 className="font-display text-xl font-bold text-white mb-2">Email verification</h1>
          <p className="text-sm text-slate-500 mb-4">Open the verification link from your email, or request a new one from Settings.</p>
          <Link to="/settings" className="btn-primary">Open Settings</Link>
        </div>
      )}
    </div>
  );
}
