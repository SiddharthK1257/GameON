import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, KeyRound, Mail, Trash2, Shield, Bell, Upload, Lock, Palette, Snowflake, Sparkles } from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useTheme } from '../lib/theme';
import { useToast } from '../App';
import { Loading, ErrorState, Avatar } from '../components/layout';
import type { User } from '../lib/types';

const NOTIF_KEYS: { key: string; label: string; desc: string }[] = [
  { key: 'friendRequest', label: 'Friend requests', desc: 'When someone sends you a friend request' },
  { key: 'message', label: 'New messages', desc: 'Real-time chat notifications' },
  { key: 'priceDrop', label: 'Wishlist price drops', desc: 'When a wishlisted game goes on sale' },
  { key: 'discount', label: 'Discounts & sales', desc: 'Store-wide promotions' },
  { key: 'release', label: 'New releases', desc: 'New game announcements' },
  { key: 'social', label: 'Likes & comments', desc: 'Community activity on your posts' },
  { key: 'purchase', label: 'Purchase updates', desc: 'Order confirmations and receipts' },
  { key: 'security', label: 'Security alerts', desc: 'Password changes and sign-ins' },
];

const SECTION_BTN = 'w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors';

export default function SettingsPage() {
  const { user, fetchUser } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [section, setSection] = useState<'appearance' | 'profile' | 'security' | 'privacy' | 'notifications' | 'danger'>('appearance');

  const meQ = useQuery({
    queryKey: ['me'],
    queryFn: () => api.get('/auth/me').then((r) => r.data.user as User),
  });
  const u = meQ.data || user;

  // ---- profile form ----
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [country, setCountry] = useState('');
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  useEffect(() => {
    if (u && loadedFor !== u.id) {
      setDisplayName(u.displayName || '');
      setUsername(u.username || '');
      setBio(u.bio || '');
      setCountry(u.country || '');
      setLoadedFor(u.id);
    }
  }, [u, loadedFor]);

  const saveProfile = useMutation({
    mutationFn: () => {
      const uname = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(uname)) throw new Error('Username must be 3-20 chars: lowercase letters, numbers, underscores');
      return api.put('/auth/me', { displayName, bio, country, username: uname });
    },
    onSuccess: () => {
      toast('Profile saved', 'success');
      qc.invalidateQueries({ queryKey: ['me'] });
      qc.invalidateQueries({ queryKey: ['profile'] });
      fetchUser();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- avatar / banner upload ----
  const avatarInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);
  const uploadImage = useMutation({
    mutationFn: ({ kind, file }: { kind: 'avatar' | 'banner'; file: File }) => {
      const fd = new FormData();
      fd.append(kind, file);
      return api.post(`/auth/${kind}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    },
    onMutate: ({ file }) => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
      setAvatarPreview(URL.createObjectURL(file));
    },
    onSuccess: (res) => {
      const patch = res.data.avatarUrl ? { avatarUrl: res.data.avatarUrl } : { bannerUrl: res.data.bannerUrl };
      api.put('/auth/me', patch).then(() => {
        toast('Image updated', 'success');
        setAvatarPreview(null);
        qc.invalidateQueries({ queryKey: ['me'] });
        fetchUser();
      });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- password ----
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPassword2, setNewPassword2] = useState('');
  const changePassword = useMutation({
    mutationFn: () => api.put('/auth/password', { currentPassword, newPassword }),
    onSuccess: () => {
      toast('Password changed', 'success');
      setCurrentPassword(''); setNewPassword(''); setNewPassword2('');
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- email ----
  const [emailPassword, setEmailPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const changeEmail = useMutation({
    mutationFn: () => api.put('/auth/email', { password: emailPassword, newEmail }),
    onSuccess: () => {
      toast('Email updated — verification pending', 'success');
      setEmailPassword(''); setNewEmail('');
      qc.invalidateQueries({ queryKey: ['me'] });
      fetchUser();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- privacy ----
  const [privacy, setPrivacy] = useState({ profilePublic: true, libraryPublic: false, friendsListPublic: true });
  const [privacyLoaded, setPrivacyLoaded] = useState(false);
  useEffect(() => {
    if (u?.privacy && !privacyLoaded) {
      setPrivacy({ profilePublic: u.privacy.profilePublic !== false, libraryPublic: !!u.privacy.libraryPublic, friendsListPublic: u.privacy.friendsListPublic !== false });
      setPrivacyLoaded(true);
    }
  }, [u, privacyLoaded]);
  const savePrivacy = useMutation({
    mutationFn: (p: typeof privacy) => api.put('/auth/me', { privacy: p }),
    onSuccess: () => {
      toast('Privacy settings saved', 'success');
      qc.invalidateQueries({ queryKey: ['me'] });
      fetchUser();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- notifications ----
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  useEffect(() => {
    if (u?.notificationPrefs && !prefsLoaded) {
      setPrefs({ ...u.notificationPrefs });
      setPrefsLoaded(true);
    }
  }, [u, prefsLoaded]);
  const savePrefs = useMutation({
    mutationFn: (p: Record<string, boolean>) => api.put('/auth/me', { notificationPrefs: p }),
    onSuccess: () => {
      toast('Notification preferences saved', 'success');
      qc.invalidateQueries({ queryKey: ['me'] });
      fetchUser();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- delete account ----
  const [deletePassword, setDeletePassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleteAccount = useMutation({
    mutationFn: () => api.delete('/auth/me', { data: { password: deletePassword } }),
    onSuccess: async () => {
      toast('Account deleted', 'info');
      qc.clear();
      navigate('/');
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  // ---- blocked users ----
  const blockedQ = useQuery({
    queryKey: ['blocked'],
    queryFn: () => api.get('/friends/blocked').then((r) => r.data.blocked as (User & { blocked?: boolean })[]),
  });
  const unblock = useMutation({
    mutationFn: (userId: string) => api.post(`/friends/${userId}/unblock`),
    onSuccess: () => {
      toast('User unblocked', 'success');
      qc.invalidateQueries({ queryKey: ['blocked'] });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (!u) return <Loading label="Loading settings…" />;
  if (meQ.error) return <ErrorState onRetry={() => meQ.refetch()} />;

  const resendVerify = async () => {
    try {
      const res = await api.post('/auth/resend-verification');
      toast(res.data.verifyUrl ? `Demo mode — verify at ${res.data.verifyUrl}` : 'Verification link generated', 'info');
    } catch (e) {
      toast(getErrorMessage(e), 'error');
    }
  };

  const sections = [
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'profile', label: 'Profile', icon: Save },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'privacy', label: 'Privacy', icon: Lock },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'danger', label: 'Danger zone', icon: Trash2 },
  ] as const;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Account settings</h1>
      <div className="grid md:grid-cols-[200px_1fr] gap-6">
        <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
          {sections.map((s) => (
            <button key={s.id} onClick={() => setSection(s.id)}
              className={`${SECTION_BTN} flex items-center gap-2 whitespace-nowrap ${section === s.id ? 'bg-ink-700 text-white' : 'text-slate-400 hover:bg-ink-800 hover:text-slate-200'}`}>
              <s.icon size={15} /> {s.label}
            </button>
          ))}
        </nav>

        <div className="space-y-6">
          {section === 'appearance' && <AppearanceSection toast={toast} />}

          {section === 'profile' && (
            <div className="card p-6 space-y-5">
              <div className="flex items-center gap-4">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar preview" className="rounded-full object-cover" style={{ width: 72, height: 72 }} />
                ) : (
                  <Avatar user={u} size={72} />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">{u.displayName || u.username}</p>
                  <p className="text-xs text-slate-500">@{u.username}</p>
                  <div className="flex gap-2 mt-2">
                    <button className="btn-secondary px-3 py-1.5 text-xs" onClick={() => avatarInput.current?.click()} disabled={uploadImage.isPending}>
                      <Upload size={12} /> Change avatar
                    </button>
                    <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => bannerInput.current?.click()} disabled={uploadImage.isPending}>
                      <Upload size={12} /> Change banner
                    </button>
                  </div>
                </div>
              </div>
              <input ref={avatarInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadImage.mutate({ kind: 'avatar', file: e.target.files[0] })} />
              <input ref={bannerInput} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && uploadImage.mutate({ kind: 'banner', file: e.target.files[0] })} />

              <div>
                <label className="label">Display name</label>
                <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} />
              </div>
              <div>
                <label className="label">Username</label>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} maxLength={20} placeholder="3-20 chars: letters, numbers, underscores" />
                <p className="text-[11px] text-slate-500 mt-1">Your profile URL will update to /u/{username || '…'}</p>
              </div>
              <div>
                <label className="label">Bio</label>
                <textarea className="input min-h-[90px]" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={300} placeholder="Tell the community about yourself…" />
              </div>
              <div className="max-w-xs">
                <label className="label">Country</label>
                <input className="input" value={country} onChange={(e) => setCountry(e.target.value)} maxLength={40} />
              </div>
              <div className="flex items-center gap-3">
                <button className="btn-primary" onClick={() => saveProfile.mutate()} disabled={saveProfile.isPending}>
                  <Save size={14} /> Save profile
                </button>
                {!u.emailVerified && (
                  <span className="text-xs text-amber-400 flex items-center gap-1">
                    <Mail size={12} /> Email not verified · <button className="underline hover:text-amber-300" onClick={resendVerify}>resend link</button>
                  </span>
                )}
              </div>
            </div>
          )}

          {section === 'security' && (
            <>
              <div className="card p-6 space-y-4">
                <h3 className="font-semibold text-white flex items-center gap-2"><KeyRound size={16} /> Change password</h3>
                <div className="max-w-sm">
                  <label className="label">Current password</label>
                  <input type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
                </div>
                <div className="max-w-sm">
                  <label className="label">New password (min 8 characters)</label>
                  <input type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
                </div>
                <div className="max-w-sm">
                  <label className="label">Confirm new password</label>
                  <input type="password" className="input" value={newPassword2} onChange={(e) => setNewPassword2(e.target.value)} autoComplete="new-password" />
                  {newPassword2 && newPassword !== newPassword2 && <p className="text-xs text-rose-400 mt-1">Passwords don't match</p>}
                </div>
                <button className="btn-primary" disabled={changePassword.isPending || !currentPassword || newPassword.length < 8 || newPassword !== newPassword2}
                  onClick={() => changePassword.mutate()}>
                  Update password
                </button>
              </div>
              <div className="card p-6 space-y-4">
                <h3 className="font-semibold text-white flex items-center gap-2"><Mail size={16} /> Change email</h3>
                <p className="text-xs text-slate-500">Current: <span className="text-slate-300">{u.email}</span> {u.emailVerified ? <span className="chip bg-neon-green/10 text-neon-green text-[10px] ml-1">verified</span> : <span className="chip bg-amber-500/10 text-amber-400 text-[10px] ml-1">unverified</span>}</p>
                <div className="max-w-sm">
                  <label className="label">Confirm with current password</label>
                  <input type="password" className="input" value={emailPassword} onChange={(e) => setEmailPassword(e.target.value)} autoComplete="current-password" />
                </div>
                <div className="max-w-sm">
                  <label className="label">New email</label>
                  <input type="email" className="input" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" />
                </div>
                <button className="btn-primary" disabled={changeEmail.isPending || !emailPassword || !/^\S+@\S+\.\S+$/.test(newEmail)} onClick={() => changeEmail.mutate()}>
                  Update email
                </button>
              </div>
            </>
          )}

          {section === 'privacy' && (
            <>
              <div className="card p-6 space-y-4">
                <h3 className="font-semibold text-white">Profile visibility</h3>
                {([
                  ['profilePublic', 'Public profile', 'Anyone can view your profile page'],
                  ['libraryPublic', 'Show my game library', 'Others can see games you own and your playtime'],
                  ['friendsListPublic', 'Show my friends list', "Others can see who you're connected with"],
                ] as const).map(([key, label, desc]) => (
                  <label key={key} className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" className="mt-1 accent-[#8b5cf6]" checked={privacy[key]} onChange={(e) => setPrivacy({ ...privacy, [key]: e.target.checked })} />
                    <span>
                      <span className="text-sm text-slate-200 block">{label}</span>
                      <span className="text-xs text-slate-500">{desc}</span>
                    </span>
                  </label>
                ))}
                <button className="btn-primary" disabled={savePrivacy.isPending} onClick={() => savePrivacy.mutate(privacy)}>Save privacy</button>
              </div>
              <div className="card p-6">
                <h3 className="font-semibold text-white mb-3">Blocked users</h3>
                {blockedQ.isLoading ? <Loading /> : (blockedQ.data?.length || 0) === 0 ? (
                  <p className="text-sm text-slate-500">You haven't blocked anyone.</p>
                ) : (
                  <div className="space-y-2">
                    {blockedQ.data!.map((b) => (
                      <div key={b.id || b._id} className="flex items-center gap-3 py-2">
                        <Avatar user={b} size={32} />
                        <span className="text-sm text-slate-200 flex-1">{b.displayName || b.username} <span className="text-slate-500">@{b.username}</span></span>
                        <button className="btn-secondary px-3 py-1 text-xs" onClick={() => unblock.mutate(b.id || b._id!)} disabled={unblock.isPending}>Unblock</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {section === 'notifications' && (
            <div className="card p-6 space-y-4">
              <h3 className="font-semibold text-white">Notification preferences</h3>
              {!prefsLoaded && !Object.keys(prefs).length ? <Loading /> : (
                <>
                  <div className="space-y-3">
                    {NOTIF_KEYS.map(({ key, label, desc }) => (
                      <label key={key} className="flex items-start gap-3 cursor-pointer">
                        <input type="checkbox" className="mt-1 accent-[#8b5cf6]" checked={prefs[key] !== false} onChange={(e) => setPrefs({ ...prefs, [key]: e.target.checked })} />
                        <span>
                          <span className="text-sm text-slate-200 block">{label}</span>
                          <span className="text-xs text-slate-500">{desc}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <button className="btn-primary" disabled={savePrefs.isPending} onClick={() => savePrefs.mutate(prefs)}>Save preferences</button>
                </>
              )}
            </div>
          )}

          {section === 'danger' && (
            <div className="card p-6 border-rose-900/50 space-y-4">
              <h3 className="font-semibold text-rose-300">Delete account</h3>
              <p className="text-sm text-slate-400">
                This permanently deletes your account, reviews and posts. Orders are kept for accounting.
                This action cannot be undone.
              </p>
              <div className="max-w-sm">
                <label className="label">Confirm with your password</label>
                <input type="password" className="input" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} autoComplete="current-password" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input type="checkbox" className="accent-rose-500" checked={confirmDelete} onChange={(e) => setConfirmDelete(e.target.checked)} />
                I understand this is permanent
              </label>
              <button className="btn-danger" disabled={!deletePassword || !confirmDelete || deleteAccount.isPending} onClick={() => deleteAccount.mutate()}>
                <Trash2 size={14} /> Delete my account forever
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---- Appearance: Default Dark vs Christmas theme + snow toggle ----
function AppearanceSection({ toast }: { toast: ReturnType<typeof useToast> }) {
  const theme = useTheme();
  const current = theme.theme;
  const isChristmas = current === 'christmas';

  return (
    <div className="card p-6 space-y-5">
      <div>
        <h3 className="font-semibold text-white flex items-center gap-2"><Palette size={16} className="text-accent-soft" /> Theme</h3>
        <p className="text-xs text-slate-500 mt-1">Switch the storefront's seasonal look. Layout and readability stay the same in both themes.</p>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <button
          onClick={() => { theme.setTheme('default'); toast('Default dark theme applied', 'success'); }}
          className={`text-left p-4 rounded-xl border transition-all ${!isChristmas ? 'border-accent bg-accent/10 shadow-glow' : 'border-ink-600 hover:border-ink-500'}`}
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-white"><Sparkles size={15} className="text-slate-300" /> Default Dark</span>
          <span className="block text-xs text-slate-500 mt-1.5">The classic GameON look — deep ink with neon accents.</span>
          {!isChristmas && <span className="chip bg-accent/20 text-accent-soft text-[10px] mt-2 inline-block">Active</span>}
        </button>
        <button
          onClick={() => { theme.setTheme('christmas'); toast('Christmas theme applied — happy holidays!', 'success'); }}
          className={`text-left p-4 rounded-xl border transition-all ${isChristmas ? 'border-accent bg-accent/10 shadow-glow' : 'border-ink-600 hover:border-ink-500'}`}
        >
          <span className="flex items-center gap-2 text-sm font-semibold text-white"><Snowflake size={15} className="text-sky-300" /> Christmas</span>
          <span className="block text-xs text-slate-500 mt-1.5">Winter gradients, festive accents and holiday storefront styling.</span>
          {isChristmas && <span className="chip bg-accent/20 text-accent-soft text-[10px] mt-2 inline-block">Active</span>}
        </button>
      </div>
      <label className="flex items-center gap-3 cursor-pointer pt-2 border-t border-ink-700">
        <input type="checkbox" className="accent-[#8b5cf6]" checked={theme.snowEnabled} onChange={(e) => theme.setSnow(e.target.checked)} />
        <span>
          <span className="text-sm text-slate-200 block flex items-center gap-1.5"><Snowflake size={13} className="text-sky-300" /> Falling snow animation</span>
          <span className="text-xs text-slate-500">Lightweight particle layer; disable it if you prefer a calmer storefront.</span>
        </span>
      </label>
    </div>
  );
}
