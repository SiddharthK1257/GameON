import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, Crown, UserPlus, LogOut, Trash2, ThumbsUp, MessageSquare, Plus, Share2 } from 'lucide-react';
import { api, getErrorMessage, mediaUrl, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState, Avatar } from '../components/layout';
import type { Group, Post, User } from '../lib/types';

export default function GroupPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [postBody, setPostBody] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['group', slug],
    queryFn: () => api.get(`/community/groups/${slug}`).then((r) => r.data),
  });

  const postsQ = useQuery({
    queryKey: ['group-posts', slug],
    queryFn: () => api.get('/community/posts', { params: { groupId: data?.group?._id, limit: 20 } }).then((r) => r.data.posts as Post[]),
    enabled: !!data?.group?._id,
  });

  const group: Group | undefined = data?.group;
  const members = (group?.members || []) as User[];
  const isMember = !!(user && members.some((m) => (m.id || (m as any)._id) === (user.id || (user as any)._id)));
  const isOwner = !!(user && group && (group.owner as User) && ((group.owner as User).id || (group.owner as any)._id) === (user.id || (user as any)._id));

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['group', slug] });
    qc.invalidateQueries({ queryKey: ['groups'] });
  };

  const join = useMutation({
    mutationFn: () => api.post(`/community/groups/${slug}/join`),
    onSuccess: (res) => { toast(res.data.message, 'success'); invalidate(); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const leave = useMutation({
    mutationFn: () => api.post(`/community/groups/${slug}/leave`),
    onSuccess: (res) => { toast(res.data.message, 'info'); invalidate(); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const removeGroup = useMutation({
    mutationFn: () => api.delete(`/community/groups/${slug}`),
    onSuccess: () => { toast('Group deleted', 'info'); qc.invalidateQueries({ queryKey: ['groups'] }); navigate('/community'); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const createPost = useMutation({
    mutationFn: () => api.post('/community/posts', { body: postBody, groupId: group?._id }),
    onSuccess: () => {
      setPostBody('');
      toast('Posted to group', 'success');
      qc.invalidateQueries({ queryKey: ['group-posts', slug] });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const likePost = useMutation({
    mutationFn: (postId: string) => api.post(`/community/posts/${postId}/like`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['group-posts', slug] }),
  });

  if (isLoading) return <Loading label="Loading group…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  if (!group) return <EmptyState title="Group not found" action={<Link to="/community" className="btn-primary">Back to community</Link>} />;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 animate-fadeUp">
      <div className="card overflow-hidden">
        {group.coverUrl && (
          <img src={mediaUrl(group.coverUrl)} alt={`${group.name} cover`} className="w-full aspect-[16/5] sm:aspect-[16/4] object-cover" loading="lazy" />
        )}
        <div className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-white">{group.name}</h1>
            <p className="text-sm text-slate-400 mt-1 whitespace-pre-wrap">{group.description || 'No description yet.'}</p>
            <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1"><Users size={13} /> {group.memberCount ?? members.length} members</span>
              <span className="flex items-center gap-1">
                <Crown size={13} className="text-amber-400" />
                Owned by <Link to={`/u/${(group.owner as User)?.username}`} className="hover:text-accent-soft">{(group.owner as User)?.displayName || (group.owner as User)?.username}</Link>
              </span>
              {group.game && (
                <Link to={`/games/${(group.game as any).slug}`} className="hover:text-accent-soft">▸ {(group.game as any).title}</Link>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            {!user ? (
              <Link to="/login" className="btn-primary">Sign in to join</Link>
            ) : isOwner ? (
              <button className="btn-danger" onClick={() => { if (confirm('Delete this group and remove its posts?')) removeGroup.mutate(); }} disabled={removeGroup.isPending}>
                <Trash2 size={14} /> Delete group
              </button>
            ) : isMember ? (
              <button className="btn-secondary" onClick={() => leave.mutate()} disabled={leave.isPending}>
                <LogOut size={14} /> Leave group
              </button>
            ) : (
              <button className="btn-primary" onClick={() => join.mutate()} disabled={join.isPending}>
                <UserPlus size={14} /> Join group
              </button>
            )}
          </div>
        </div>

        {/* Members preview */}
        <div className="mt-5 pt-4 border-t border-ink-700">
          <p className="label">Members</p>
          <div className="flex flex-wrap gap-2 mt-1">
            {members.slice(0, 18).map((m) => (
              <Link key={(m.id || (m as any)._id) as string} to={`/u/${m.username}`} className="flex items-center gap-1.5 rounded-full bg-ink-800 pl-0.5 pr-3 py-0.5 hover:bg-ink-700">
                <Avatar user={m} size={22} />
                <span className="text-xs text-slate-300">{m.displayName || m.username}</span>
              </Link>
            ))}
            {members.length > 18 && <span className="text-xs text-slate-500 self-center">+{members.length - 18} more</span>}
          </div>
        </div>
        </div>
      </div>

      {/* Group feed */}
      <div className="mt-6">
        <h2 className="font-display text-lg font-bold text-white mb-3">Group activity</h2>

        {user && isMember && (
          <div className="card p-4 mb-4">
            <textarea value={postBody} onChange={(e) => setPostBody(e.target.value)} rows={2} placeholder={`Post in ${group.name}…`} className="input resize-none" />
            <div className="flex justify-end mt-2">
              <button className="btn-primary" disabled={!postBody.trim() || createPost.isPending} onClick={() => createPost.mutate()}>
                <Plus size={14} /> {createPost.isPending ? 'Posting…' : 'Post'}
              </button>
            </div>
          </div>
        )}

        {postsQ.isLoading ? <Loading /> : (postsQ.data?.length || 0) === 0 ? (
          <EmptyState title="No posts in this group yet" subtitle={isMember ? 'Start the conversation above.' : 'Join the group to start posting.'} />
        ) : (
          <div className="space-y-3">
            {postsQ.data!.map((p) => (
              <div key={p._id} className="card p-4">
                <div className="flex items-center gap-3">
                  <Link to={`/u/${p.author?.username}`}><Avatar user={p.author} size={34} /></Link>
                  <div className="min-w-0 flex-1">
                    <Link to={`/u/${p.author?.username}`} className="text-sm font-semibold text-slate-100 hover:text-accent-soft">
                      {p.author?.displayName || p.author?.username}
                    </Link>
                    <p className="text-xs text-slate-500">{timeAgo(p.createdAt)}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm text-slate-200 whitespace-pre-line">{p.body}</p>
                <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
                  <button
                    className={`flex items-center gap-1 hover:text-accent-soft ${(p as any).liked ? 'text-accent-soft' : ''}`}
                    onClick={() => user && likePost.mutate(p._id)}
                  >
                    <ThumbsUp size={13} /> {p.likeCount ?? 0}
                  </button>
                  <span className="flex items-center gap-1"><MessageSquare size={13} /> {p.commentCount}</span>
                  <span className="flex items-center gap-1"><Share2 size={13} /> {p.shareCount}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
