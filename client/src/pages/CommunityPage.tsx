import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ThumbsUp, MessageSquare, Share2, Flag, Plus, Users, Flame, ImagePlus } from 'lucide-react';
import { api, mediaUrl, getErrorMessage, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getSocket } from '../lib/socket';
import { useToast } from '../App';
import { Avatar } from '../components/UserMenu';
import { Loading, ErrorState, EmptyState } from '../components/layout';
import type { Post, Group, User } from '../lib/types';

export default function CommunityPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [postBody, setPostBody] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['community', 'posts', page],
    queryFn: () => api.get('/community/posts', { params: { page, limit: 10 } }).then((r) => r.data),
  });
  const { data: groupData } = useQuery({
    queryKey: ['groups'],
    queryFn: () => api.get('/community/groups').then((r) => r.data),
  });
  const { data: activeData } = useQuery({
    queryKey: ['active-players'],
    queryFn: () => api.get('/community/active-players').then((r) => r.data),
  });

  const createPost = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('body', postBody);
      images.forEach((img) => fd.append('images', img));
      return api.post('/community/posts', fd);
    },
    onSuccess: () => {
      setPostBody('');
      setImages([]);
      setImagePreviews([]);
      qc.invalidateQueries({ queryKey: ['community'] });
      toast('Posted!', 'success');
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const groups: Group[] = groupData?.groups || [];
  const active: User[] = activeData?.users || [];

  const pickImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    setImages(files);
    setImagePreviews(files.map((f) => URL.createObjectURL(f)));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Community</h1>
      <div className="grid lg:grid-cols-[1fr_300px] gap-6">
        <div className="space-y-4">
          {user && (
            <div className="card p-4">
              <textarea value={postBody} onChange={(e) => setPostBody(e.target.value)} rows={2} placeholder="Share something with the community…" className="input resize-none" />
              {imagePreviews.length > 0 && (
                <div className="flex gap-2 mt-2">
                  {imagePreviews.map((src, i) => <img key={i} src={src} alt="" className="w-16 h-16 object-cover rounded-lg" />)}
                </div>
              )}
              <div className="flex items-center justify-between mt-2">
                <label className="btn-ghost text-xs cursor-pointer">
                  <ImagePlus size={14} /> Images ({images.length}/4)
                  <input type="file" accept="image/*" multiple hidden onChange={pickImages} />
                </label>
                <button className="btn-primary" disabled={!postBody.trim() || createPost.isPending} onClick={() => createPost.mutate()}>
                  <Plus size={14} /> {createPost.isPending ? 'Posting…' : 'Post'}
                </button>
              </div>
            </div>
          )}

          {isLoading ? <Loading label="Loading feed…" /> : error ? <ErrorState onRetry={() => refetch()} /> : (
            <>
              {(data?.posts || []).length === 0 && <EmptyState title="No posts yet" subtitle="Be the first to share something!" />}
              {(data?.posts || []).map((p: Post) => <PostCard key={p._id} post={p} />)}
              {(data?.pages || 1) > 1 && (
                <div className="flex justify-center gap-2 pt-2">
                  <button className="btn-secondary px-3 py-1.5 text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
                  <span className="px-3 py-1.5 text-xs text-slate-500">Page {page} of {data.pages}</span>
                  <button className="btn-secondary px-3 py-1.5 text-xs" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="space-y-4">
          <section className="card p-4">
            <h3 className="font-semibold text-sm flex items-center gap-1.5 mb-3"><Users size={15} className="text-accent" /> Groups</h3>
            <div className="space-y-2">
              {groups.slice(0, 6).map((g) => (
                <Link key={g.slug} to={`/groups/${g.slug}`} className="block text-sm text-slate-300 hover:text-accent-soft">
                  {g.name} <span className="text-xs text-slate-500">· {g.memberCount} members</span>
                </Link>
              ))}
              {!groups.length && <p className="text-xs text-slate-500">No groups yet.</p>}
            </div>
            {user && <CreateGroupButton />}
          </section>

          <section className="card p-4">
            <h3 className="font-semibold text-sm flex items-center gap-1.5 mb-3"><Flame size={15} className="text-orange-400" /> Active players</h3>
            <div className="space-y-2">
              {active.slice(0, 6).map((u) => (
                <Link key={u.username} to={`/u/${u.username}`} className="flex items-center gap-2 group">
                  <div className="relative">
                    <Avatar user={u} size={30} />
                    {u.online && <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-neon-green border-2 border-ink-850" />}
                  </div>
                  <span className="text-sm text-slate-300 group-hover:text-accent-soft truncate">{u.displayName || u.username}</span>
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function CreateGroupButton() {
  const qc = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });

  const create = useMutation({
    mutationFn: () => api.post('/community/groups', form),
    onSuccess: () => {
      toast('Group created!', 'success');
      qc.invalidateQueries({ queryKey: ['groups'] });
      setOpen(false);
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (!open)
    return <button className="btn-ghost text-xs mt-3 px-0" onClick={() => setOpen(true)}><Plus size={13} /> Create a group</button>;
  return (
    <div className="mt-3 space-y-2">
      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Group name" className="input" />
      <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this group about?" rows={2} className="input" />
      <div className="flex gap-2">
        <button className="btn-primary flex-1 text-xs" disabled={!form.name.trim() || create.isPending} onClick={() => create.mutate()}>Create</button>
        <button className="btn-secondary text-xs" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

export function PostCard({ post }: { post: Post }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const [showComments, setShowComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [comments, setComments] = useState<any[]>([]);
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const like = useMutation({
    mutationFn: () => api.post(`/community/posts/${post._id}/like`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['community'] }),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const share = useMutation({
    mutationFn: () => api.post(`/community/posts/${post._id}/share`),
    onSuccess: () => { toast('Post shared on your feed', 'success'); qc.invalidateQueries({ queryKey: ['community'] }); },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const report = useMutation({
    mutationFn: () => api.post('/community/reports', { targetType: 'post', targetId: post._id, reason: 'Inappropriate content' }),
    onSuccess: () => toast('Report submitted — moderators will review it', 'success'),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const loadComments = async () => {
    setShowComments((v) => !v);
    if (!showComments) {
      try {
        const { data } = await api.get(`/community/posts/${post._id}/comments`);
        setComments(data.comments || []);
      } catch (e) { toast(getErrorMessage(e), 'error'); }
    }
  };

  const addComment = async (parentId?: string) => {
    if (!commentText.trim() && !parentId) return;
    const body = parentId ? (document.getElementById(`reply-${parentId}`) as HTMLInputElement)?.value : commentText;
    if (!body?.trim()) return;
    try {
      const { data } = await api.post(`/community/posts/${post._id}/comments`, { body, parentId });
      setComments((c) => [...c, data.comment]);
      setCommentText('');
      if (parentId) setReplyTo(null);
      qc.invalidateQueries({ queryKey: ['community'] });
    } catch (e) { toast(getErrorMessage(e), 'error'); }
  };

  const isMine = user && (post.author as any)?.id === user.id || (post.author as any)?._id === user?.id;

  return (
    <article className="card p-4">
      <div className="flex items-center gap-3">
        <Link to={`/u/${post.author?.username}`}><Avatar user={post.author} size={38} /></Link>
        <div className="flex-1 min-w-0">
          <Link to={`/u/${post.author?.username}`} className="text-sm font-semibold text-slate-100 hover:text-accent-soft">
            {post.author?.displayName || post.author?.username}
          </Link>
          {post.game && (
            <Link to={`/games/${(post.game as any).slug}`} className="text-xs text-slate-500 hover:text-accent-soft block truncate">
              ▸ {(post.game as any).title}
            </Link>
          )}
        </div>
        <span className="text-xs text-slate-500 shrink-0">{timeAgo(post.createdAt)}</span>
      </div>

      <p className="mt-3 text-sm text-slate-200 whitespace-pre-line">{post.body}</p>
      {(post.images?.length ?? 0) > 0 && (
        <div className={`mt-3 grid gap-2 ${(post.images?.length ?? 0) > 1 ? 'grid-cols-2' : ''}`}>
          {post.images!.map((src, i) => (
            <img key={i} src={mediaUrl(src)} alt="" loading="lazy" className="rounded-lg w-full object-cover max-h-80" />
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-4 text-xs text-slate-500">
        <button onClick={() => like.mutate()} className={`flex items-center gap-1 hover:text-accent-soft ${post.liked ? 'text-accent-soft' : ''}`}>
          <ThumbsUp size={13} /> {post.likeCount ?? post.likes?.length ?? 0}
        </button>
        <button onClick={loadComments} className="flex items-center gap-1 hover:text-accent-soft">
          <MessageSquare size={13} /> {post.commentCount}
        </button>
        <button onClick={() => share.mutate()} className="flex items-center gap-1 hover:text-accent-soft"><Share2 size={13} /> {post.shareCount}</button>
        {!isMine && (
          <button onClick={() => report.mutate()} className="ml-auto flex items-center gap-1 hover:text-rose-400"><Flag size={12} /> Report</button>
        )}
        {isMine && (
          <button
            onClick={async () => {
              try { await api.delete(`/community/posts/${post._id}`); qc.invalidateQueries({ queryKey: ['community'] }); }
              catch (e) { toast(getErrorMessage(e), 'error'); }
            }}
            className="ml-auto text-rose-400 hover:text-rose-300"
          >
            Delete
          </button>
        )}
      </div>

      {showComments && (
        <div className="mt-3 pt-3 border-t border-ink-700 space-y-2">
          {comments.length === 0 && <p className="text-xs text-slate-500">No comments yet.</p>}
          {comments.map((c) => (
            <div key={c._id} className="flex gap-2">
              <Avatar user={c.author} size={26} />
              <div className="flex-1 bg-ink-800 rounded-lg px-3 py-2">
                <p className="text-xs font-semibold text-slate-200">{c.author?.displayName || c.author?.username}</p>
                <p className="text-xs text-slate-300">{c.body}</p>
                <div className="flex gap-3 mt-1 text-[10px] text-slate-500">
                  <button onClick={async () => { await api.post(`/community/comments/${c._id}/like`); loadComments(); setComments([]); setShowComments(true); }}>♥ {c.likes?.length || 0}</button>
                  <button onClick={() => setReplyTo(replyTo === c._id ? null : c._id)}>Reply</button>
                </div>
                {replyTo === c._id && (
                  <div className="flex gap-1 mt-1.5">
                    <input id={`reply-${c._id}`} placeholder={`Reply to ${c.author?.username}…`} className="input text-xs py-1" />
                    <button className="btn-primary px-2 py-1 text-xs" onClick={() => addComment(c._id)}>Send</button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {user && (
            <div className="flex gap-2">
              <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Write a comment…" className="input text-sm"
                onKeyDown={(e) => e.key === 'Enter' && addComment()} />
              <button className="btn-primary px-3" onClick={() => addComment()}>Send</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
