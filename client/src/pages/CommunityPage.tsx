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

  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const createPost = useMutation({
    mutationFn: async () => {
      const fd = new FormData();
      fd.append('body', postBody);
      images.forEach((img) => fd.append('images', img));
      return api.post('/community/posts', fd, {
        onUploadProgress: (e) => setUploadPct(e.total ? Math.round((e.loaded / e.total) * 100) : null),
      });
    },
    onSettled: () => setUploadPct(null),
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
    const all = Array.from(e.target.files || []);
    const valid: File[] = [];
    for (const f of all.slice(0, 4)) {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)) {
        toast(`"${f.name}" is not a supported image (JPEG/PNG/WebP/GIF only)`, 'error');
        continue;
      }
      if (f.size > 8 * 1024 * 1024) {
        toast(`"${f.name}" is larger than 8MB`, 'error');
        continue;
      }
      valid.push(f);
    }
    imagePreviews.forEach((u) => URL.revokeObjectURL(u));
    setImages(valid);
    setImagePreviews(valid.map((f) => URL.createObjectURL(f)));
    e.target.value = '';
  };

  const removeImage = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setImagePreviews((prev) => prev.filter((_, i) => i !== idx));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-6">Community</h1>
      <div className="grid lg:grid-cols-[1fr_300px] gap-6">
        <div className="space-y-4">
          {user && (
            <div className="card p-4">
              <textarea value={postBody} onChange={(e) => setPostBody(e.target.value)} rows={2} placeholder="Share something with the community…" className="input resize-none" />
              {createPost.isPending && uploadPct != null && (
                <div className="mt-2 h-1.5 rounded-full bg-ink-700 overflow-hidden" role="progressbar" aria-valuenow={uploadPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-accent transition-all" style={{ width: `${uploadPct}%` }} />
                </div>
              )}
              {imagePreviews.length > 0 && (
                <div className="flex gap-2 mt-2 flex-wrap">
                  {imagePreviews.map((src, i) => (
                    <div key={i} className="relative group">
                      <img src={src} alt={`Upload preview ${i + 1}`} className="w-16 h-16 object-cover rounded-lg" />
                      <button onClick={() => removeImage(i)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-500 text-white text-xs leading-none opacity-0 group-hover:opacity-100" aria-label="Remove image">×</button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between mt-2">
                <label className="btn-ghost text-xs cursor-pointer">
                  <ImagePlus size={14} /> Images ({images.length}/4)
                  <input type="file" accept="image/*" multiple hidden onChange={pickImages} />
                </label>
                <button className="btn-primary" disabled={!postBody.trim() || createPost.isPending} onClick={() => createPost.mutate()}>
                  <Plus size={14} /> {createPost.isPending ? (uploadPct != null ? `Uploading… ${uploadPct}%` : 'Posting…') : 'Post'}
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
                <Link key={g.slug} to={`/groups/${g.slug}`} className="flex items-center gap-2 text-sm text-slate-300 hover:text-accent-soft">
                  {g.coverUrl && <img src={mediaUrl(g.coverUrl)} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" loading="lazy" />}
                  <span className="min-w-0 truncate">{g.name} <span className="text-xs text-slate-500">· {g.memberCount} members</span></span>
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
  const [cover, setCover] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const pickCover = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(f.type)) {
      toast('Cover must be a JPEG, PNG, WebP or GIF image', 'error');
      return;
    }
    if (f.size > 8 * 1024 * 1024) { toast('Cover image must be under 8MB', 'error'); return; }
    if (coverPreview) URL.revokeObjectURL(coverPreview);
    setCover(f);
    setCoverPreview(URL.createObjectURL(f));
  };

  const create = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('name', form.name);
      fd.append('description', form.description);
      if (cover) fd.append('cover', cover);
      return api.post('/community/groups', fd);
    },
    onSuccess: () => {
      toast('Group created!', 'success');
      qc.invalidateQueries({ queryKey: ['groups'] });
      setOpen(false);
      setCover(null);
      setCoverPreview(null);
      setForm({ name: '', description: '' });
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (!open)
    return <button className="btn-ghost text-xs mt-3 px-0" onClick={() => setOpen(true)}><Plus size={13} /> Create a group</button>;
  return (
    <div className="mt-3 space-y-2">
      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Group name" className="input" />
      <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What is this group about?" rows={2} className="input" />
      <label className="btn-secondary w-full text-xs cursor-pointer">
        <ImagePlus size={13} /> {cover ? 'Change cover image' : 'Add cover image (optional)'}
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={pickCover} />
      </label>
      {coverPreview && (
        <div className="relative">
          <img src={coverPreview} alt="Group cover preview" className="w-full aspect-[16/6] object-cover rounded-lg" />
          <button onClick={() => { setCover(null); setCoverPreview(null); }} className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-500 text-white text-sm leading-none" aria-label="Remove cover image">×</button>
        </div>
      )}
      <div className="flex gap-2">
        <button className="btn-primary flex-1 text-xs" disabled={!form.name.trim() || create.isPending} onClick={() => create.mutate()}>{create.isPending ? 'Creating…' : 'Create'}</button>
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
    mutationFn: () => api.post('/community/reports', { targetType: 'post', targetId: post._id, reason: 'inappropriate' }),
    onSuccess: () => toast('Report submitted — moderators will review it', 'success'),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  const fetchComments = async () => {
    try {
      const { data } = await api.get(`/community/posts/${post._id}/comments`);
      setComments(data.comments || []);
      return data.comments || [];
    } catch (e) { toast(getErrorMessage(e), 'error'); return []; }
  };

  const loadComments = async () => {
    const opening = !showComments;
    setShowComments(opening);
    if (opening) await fetchComments();
  };

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  const addComment = async (parentId?: string) => {
    if (!commentText.trim() && !parentId) return;
    const body = parentId ? (document.getElementById(`reply-${parentId}`) as HTMLInputElement)?.value : commentText;
    if (!body?.trim()) return;
    try {
      // Backend field is `parent` (see communityRoutes POST /posts/:id/comments).
      const { data } = await api.post(`/community/posts/${post._id}/comments`, { body, parent: parentId || null });
      setComments((c) => [...c, data.comment]);
      setCommentText('');
      if (parentId) setReplyTo(null);
      qc.invalidateQueries({ queryKey: ['community'] });
    } catch (e) { toast(getErrorMessage(e), 'error'); }
  };

  const likeComment = async (c: any) => {
    const prev = comments;
    // optimistic toggle
    setComments((cur) => cur.map((x) => x._id === c._id
      ? { ...x, likes: x.likes?.includes(user?.id) ? x.likes.filter((u: string) => u !== user?.id) : [...(x.likes || []), user?.id] }
      : x));
    try {
      const { data } = await api.post(`/community/comments/${c._id}/like`);
      setComments((cur) => cur.map((x) => x._id === c._id
        ? { ...x, likes: data.liked ? [...new Set([...(x.likes || []), user?.id])] : (x.likes || []).filter((u: string) => u !== user?.id) }
        : x));
    } catch (e) {
      setComments(prev); // rollback
      toast(getErrorMessage(e), 'error');
    }
  };

  const saveEdit = async (id: string) => {
    if (!editText.trim()) return;
    try {
      const { data } = await api.put(`/community/comments/${id}`, { body: editText.trim() });
      setComments((cur) => cur.map((x) => x._id === id ? data.comment : x));
      setEditingId(null);
      toast('Comment updated', 'success');
    } catch (e) { toast(getErrorMessage(e), 'error'); }
  };

  const deleteComment = async (id: string) => {
    if (!confirm('Delete this comment?')) return;
    try {
      await api.delete(`/community/comments/${id}`);
      setComments((cur) => cur.filter((x) => x._id !== id && x.parent !== id));
      qc.invalidateQueries({ queryKey: ['community'] });
      toast('Comment deleted', 'info');
    } catch (e) { toast(getErrorMessage(e), 'error'); }
  };

  const isMine = !!user && (((post.author as any)?.id === user.id) || ((post.author as any)?._id === user?.id));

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
          {comments.map((c) => {
            const mine = !!user && (((c.author as any)?.id === user.id) || ((c.author as any)?._id === user?.id) || (c.author as any)?.id === user?.id);
            const likedByMe = !!user && (c.likes || []).some((u: any) => String(u) === String(user.id));
            return (
            <div key={c._id} className="flex gap-2">
              <Avatar user={c.author} size={26} />
              <div className="flex-1 bg-ink-800 rounded-lg px-3 py-2">
                <p className="text-xs font-semibold text-slate-200">{c.author?.displayName || c.author?.username}{c.edited && <span className="ml-1.5 text-[9px] text-slate-500 font-normal">(edited)</span>}</p>
                {editingId === c._id ? (
                  <div className="mt-1 flex gap-1">
                    <input value={editText} onChange={(e) => setEditText(e.target.value)} className="input text-xs py-1" autoFocus
                      onKeyDown={(e) => { if (e.key === 'Enter') saveEdit(c._id); if (e.key === 'Escape') setEditingId(null); }} />
                    <button className="btn-primary px-2 py-1 text-xs" onClick={() => saveEdit(c._id)}>Save</button>
                    <button className="btn-secondary px-2 py-1 text-xs" onClick={() => setEditingId(null)}>Cancel</button>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-slate-300">{c.body}</p>
                    <div className="flex gap-3 mt-1 text-[10px] text-slate-500">
                      <button onClick={() => likeComment(c)} className={likedByMe ? 'text-rose-400' : 'hover:text-rose-300'}>♥ {c.likes?.length || 0}</button>
                      <button onClick={() => setReplyTo(replyTo === c._id ? null : c._id)}>Reply</button>
                      {mine && <button onClick={() => { setEditingId(c._id); setEditText(c.body); }}>Edit</button>}
                      {mine && <button onClick={() => deleteComment(c._id)} className="text-rose-400 hover:text-rose-300">Delete</button>}
                    </div>
                  </>
                )}
                {replyTo === c._id && editingId !== c._id && (
                  <div className="flex gap-1 mt-1.5">
                    <input id={`reply-${c._id}`} placeholder={`Reply to ${c.author?.username}…`} className="input text-xs py-1" />
                    <button className="btn-primary px-2 py-1 text-xs" onClick={() => addComment(c._id)}>Send</button>
                  </div>
                )}
              </div>
            </div>
            );
          })}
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
