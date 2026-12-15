import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { UserPlus, UserX, Clock, Gamepad2, Star, MessageSquare, Ban, Check, X, Settings as SettingsIcon } from 'lucide-react';
import { api, mediaUrl, getErrorMessage, formatPlaytime, formatDate, formatDateTime, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState, Avatar } from '../components/layout';
import type { User, Game, Review, Post } from '../lib/types';

interface ProfileData {
  user: User;
  library: { gameCount: number; totalMinutes: number; games: (Game & { playtimeMinutes: number; lastPlayedAt: string; completion: string })[] } | null;
  friends: (User & { online?: boolean })[] | null;
  relationship: { status: string; incoming: boolean; requestId: string; blocked: boolean } | null;
  isSelf: boolean;
  restricted?: boolean;
}

const TABS = ['Overview', 'Reviews', 'Posts', 'Friends'] as const;

const uid = (u: User | null | undefined) => u?.id || u?._id || '';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user: me } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overview');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['profile', username],
    queryFn: () => api.get(`/users/${username}`).then((r) => r.data),
  });

  const reviewsQ = useQuery({
    queryKey: ['profile-reviews', username],
    queryFn: () => api.get(`/users/${username}/reviews`).then((r) => r.data.reviews as Review[]),
    enabled: !!data,
  });
  const postsQ = useQuery({
    queryKey: ['profile-posts', username],
    queryFn: () => api.get(`/users/${username}/posts`).then((r) => r.data.posts as Post[]),
    enabled: !!data,
  });

  const act = useMutation({
    mutationFn: ({ fn }: { fn: () => Promise<unknown> }) => fn(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profile', username] });
      qc.invalidateQueries({ queryKey: ['friends'] });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading label="Loading profile…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  const profile = data as ProfileData;
  const u = profile.user;

  const rel = profile.relationship;
  const friendAction = () => {
    if (!rel) return;
    if (rel.status === 'accepted') {
      if (confirm(`Remove ${u.displayName || u.username} from your friends?`))
        act.mutate({ fn: () => api.delete(`/friends/${uid(u)}`) });
    } else if (rel.status === 'pending' && rel.incoming) {
      act.mutate({ fn: () => api.post(`/friends/requests/${rel.requestId}/accept`) });
    } else if (rel.status === 'pending' && !rel.incoming) {
      act.mutate({ fn: () => api.delete(`/friends/requests/${rel.requestId}`) });
    } else if (rel.status === 'none') {
      act.mutate({ fn: () => api.post(`/friends/request`, { userId: uid(u) }) });
    }
  };

  const friendBtnLabel =
    rel?.status === 'accepted' ? 'Remove friend'
    : rel?.status === 'pending' ? (rel.incoming ? 'Accept request' : 'Cancel request')
    : 'Add friend';

  return (
    <div className="animate-fadeUp">
      {/* Banner */}
      <div className="relative h-40 md:h-56 bg-gradient-to-r from-accent-dim/40 via-ink-800 to-neon-blue/20">
        {u.bannerUrl && <img src={mediaUrl(u.bannerUrl)} alt="" className="absolute inset-0 w-full h-full object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 to-transparent" />
      </div>

      <div className="mx-auto max-w-5xl px-4">
        <div className="flex flex-wrap items-end gap-3 sm:gap-4 -mt-12 relative">
          <div className="rounded-full ring-4 ring-ink-950">
            <Avatar user={u} size={96} />
          </div>
          <div className="flex-1 min-w-0 pb-1">
            <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2">
              {u.displayName || u.username}
              {u.online && <span className="chip bg-neon-green/15 text-neon-green text-[10px]">Online</span>}
              {rel?.blocked && <span className="chip bg-rose-500/15 text-rose-300 text-[10px]">Blocked</span>}
            </h1>
            <p className="text-sm text-slate-500">@{u.username}{u.country ? ` · ${u.country}` : ''} · joined <span title={formatDateTime(u.createdAt)}>{formatDate(u.createdAt)}</span>{u.createdAt && <> · {new Date(u.createdAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</>}</p>
          </div>
          <div className="flex gap-2 pb-1">
            {profile.isSelf ? (
              <Link to="/settings" className="btn-secondary"><SettingsIcon size={14} /> Edit profile</Link>
            ) : (
              <>
                {rel && !rel.blocked && (
                  <button className="btn-primary" onClick={friendAction} disabled={act.isPending}>
                    {rel.status === 'accepted' ? <UserX size={14} /> : rel.status === 'pending' && rel.incoming ? <Check size={14} /> : <UserPlus size={14} />}
                    {friendBtnLabel}
                  </button>
                )}
                {rel?.status === 'pending' && rel.incoming && (
                  <button className="btn-secondary" onClick={() => act.mutate({ fn: () => api.post(`/friends/requests/${rel.requestId}/decline`) })} disabled={act.isPending}>
                    <X size={14} /> Decline
                  </button>
                )}
                <Link to={`/messages`} className="btn-secondary"><MessageSquare size={14} /> Message</Link>
                {me && (
                  <button
                    className="btn-ghost text-rose-400"
                    title={rel?.blocked ? 'Unblock user' : 'Block user'}
                    onClick={() => act.mutate({ fn: () => api.post(`/friends/${uid(u)}/${rel?.blocked ? 'unblock' : 'block'}`) })}
                    disabled={act.isPending}
                  >
                    <Ban size={16} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {profile.restricted ? (
          <div className="py-16">
            <EmptyState title="This profile is private" subtitle="The user has restricted access to their profile." />
          </div>
        ) : (
          <>
            {u.bio && <p className="mt-5 text-sm text-slate-300 max-w-2xl whitespace-pre-wrap">{u.bio}</p>}

            {/* Stats */}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="card p-4 text-center">
                <p className="font-display text-xl font-bold text-white">{profile.library?.gameCount ?? '—'}</p>
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1"><Gamepad2 size={12} /> Games</p>
              </div>
              <div className="card p-4 text-center">
                <p className="font-display text-xl font-bold text-white">{profile.library ? formatPlaytime(profile.library.totalMinutes) : '—'}</p>
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1"><Clock size={12} /> Playtime</p>
              </div>
              <div className="card p-4 text-center">
                <p className="font-display text-xl font-bold text-white">{u.reviewCount ?? '—'}</p>
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1"><Star size={12} /> Reviews</p>
              </div>
              <div className="card p-4 text-center">
                <p className="font-display text-xl font-bold text-white">{u.postCount ?? '—'}</p>
                <p className="text-xs text-slate-500 flex items-center justify-center gap-1"><MessageSquare size={12} /> Posts</p>
              </div>
            </div>

            {/* Tabs */}
            <div className="mt-8 flex gap-1 border-b border-ink-700">
              {TABS.map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${tab === t ? 'text-white border-b-2 border-accent bg-ink-850/50' : 'text-slate-500 hover:text-slate-300'}`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="py-6">
              {tab === 'Overview' && (
                <div className="grid md:grid-cols-2 gap-6">
                  <section>
                    <h3 className="text-sm font-semibold text-slate-300 mb-3">Recently played</h3>
                    {profile.library?.games?.length ? (
                      <div className="space-y-2">
                        {profile.library.games.slice(0, 6).map((g) => (
                          <Link key={g._id} to={`/games/${g.slug}`} className="card p-2.5 flex items-center gap-3 hover:border-accent/50">
                            <div className="w-20 aspect-[16/9] rounded overflow-hidden bg-ink-800 shrink-0">
                              {g.coverUrl && <img src={g.coverUrl} alt={g.title} className="w-full h-full object-cover" loading="lazy" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-slate-100 truncate">{g.title}</p>
                              <p className="text-xs text-slate-500">{formatPlaytime(g.playtimeMinutes)}{g.lastPlayedAt ? ` · ${timeAgo(g.lastPlayedAt)}` : ''}</p>
                            </div>
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">No library activity{profile.library === null ? ' (library is private)' : ''}.</p>
                    )}
                  </section>
                  <section>
                    <h3 className="text-sm font-semibold text-slate-300 mb-3">Recent activity</h3>
                    {(postsQ.data?.slice(0, 5).length || 0) > 0 ? (
                      <div className="space-y-2">
                        {postsQ.data!.slice(0, 5).map((p) => (
                          <div key={p._id} className="card p-3">
                            <p className="text-sm text-slate-300 line-clamp-2">{p.body}</p>
                            <p className="text-xs text-slate-500 mt-1">{p.likeCount ?? 0} likes · {p.commentCount} comments · {timeAgo(p.createdAt)}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600">No community posts yet.</p>
                    )}
                  </section>
                </div>
              )}

              {tab === 'Reviews' && (
                reviewsQ.isLoading ? <Loading /> :
                (reviewsQ.data?.length || 0) === 0 ? <EmptyState title="No reviews yet" /> : (
                  <div className="space-y-3">
                    {reviewsQ.data!.map((r) => {
                      const game = r.game as { slug: string; title: string; coverUrl?: string };
                      return (
                        <div key={r._id} className="card p-4">
                          <div className="flex items-center gap-3 mb-2">
                            <Link to={`/games/${game.slug}`} className="flex items-center gap-2 hover:text-accent-soft">
                              {game.coverUrl && <img src={game.coverUrl} alt="" className="w-14 aspect-[16/9] rounded object-cover" loading="lazy" />}
                              <span className="text-sm font-semibold text-slate-100">{game.title}</span>
                            </Link>
                            <span className="ml-auto text-amber-400 text-sm flex items-center gap-0.5">
                              <Star size={12} fill="currentColor" /> {r.rating}/5
                            </span>
                          </div>
                          <p className="text-sm text-slate-300 whitespace-pre-wrap">{r.body}</p>
                          <p className="text-xs text-slate-500 mt-2">{r.verifiedOwner && <span className="chip bg-neon-green/10 text-neon-green text-[10px] mr-2">Verified owner</span>}{timeAgo(r.createdAt)}</p>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {tab === 'Posts' && (
                postsQ.isLoading ? <Loading /> :
                (postsQ.data?.length || 0) === 0 ? <EmptyState title="No posts yet" /> : (
                  <div className="space-y-3">
                    {postsQ.data!.map((p) => (
                      <div key={p._id} className="card p-4">
                        <p className="text-sm text-slate-200 whitespace-pre-wrap">{p.body}</p>
                        {p.images?.length ? (
                          <div className="mt-2 flex gap-2 flex-wrap">
                            {p.images.map((src, i) => <img key={i} src={src} alt="" className="rounded-lg max-h-48 object-cover" loading="lazy" />)}
                          </div>
                        ) : null}
                        <p className="text-xs text-slate-500 mt-2">{p.likeCount ?? 0} likes · {p.commentCount} comments · {timeAgo(p.createdAt)}</p>
                      </div>
                    ))}
                  </div>
                )
              )}

              {tab === 'Friends' && (
                profile.friends === null ? (
                  <EmptyState title="Friends list is private" />
                ) : (profile.friends?.length || 0) === 0 ? (
                  <EmptyState title="No friends yet" />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {profile.friends!.map((f) => (
                      <Link key={uid(f)} to={`/u/${f.username}`} className="card p-3 flex items-center gap-3 hover:border-accent/50">
                        <div className="relative">
                          <Avatar user={f} size={38} />
                          {f.online && <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-neon-green ring-2 ring-ink-850" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-100 truncate">{f.displayName || f.username}</p>
                          <p className="text-xs text-slate-500">@{f.username}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
