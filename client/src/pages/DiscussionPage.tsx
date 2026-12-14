import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowBigUp, MessageSquare, Lock, Tag } from 'lucide-react';
import { api, getErrorMessage, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useToast } from '../App';
import { Loading, ErrorState, EmptyState, Avatar } from '../components/layout';
import type { Discussion, User } from '../lib/types';

interface Reply {
  _id: string;
  author: User;
  body: string;
  upvotes: string[];
  createdAt: string;
}

const CATEGORY_COLORS: Record<string, string> = {
  general: 'bg-ink-600 text-slate-300',
  tips: 'bg-neon-blue/15 text-neon-blue',
  bug: 'bg-rose-500/15 text-rose-300',
  update: 'bg-neon-green/15 text-neon-green',
  question: 'bg-amber-500/15 text-amber-400',
};

export default function DiscussionPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [replyBody, setReplyBody] = useState('');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['discussion', id],
    queryFn: () => api.get(`/games/discussions/${id}`).then((r) => r.data),
  });

  const discussion: Discussion | undefined = data?.discussion;
  const replies: Reply[] = data?.replies || [];

  const invalidate = () => qc.invalidateQueries({ queryKey: ['discussion', id] });

  const upvote = useMutation({
    mutationFn: () => api.post(`/games/discussions/${id}/upvote`),
    onSuccess: invalidate,
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const upvoteReply = useMutation({
    mutationFn: (replyId: string) => api.post(`/games/discussions/${id}/upvote`, { replyId }),
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });
  const addReply = useMutation({
    mutationFn: () => api.post(`/games/discussions/${id}/replies`, { body: replyBody }),
    onSuccess: () => {
      setReplyBody('');
      toast('Reply posted', 'success');
      invalidate();
    },
    onError: (e) => toast(getErrorMessage(e), 'error'),
  });

  if (isLoading) return <Loading label="Loading discussion…" />;
  if (error) return <ErrorState onRetry={() => refetch()} />;
  if (!discussion) return <EmptyState title="Discussion not found" />;

  const author = discussion.author as User;
  const upvoted = user && (discussion.upvotes || []).includes(user.id);
  const gameSlug = (discussion as any).game?.slug;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 animate-fadeUp">
      <div className="card p-6">
        <div className="flex items-start gap-4">
          {/* upvote column */}
          <div className="flex flex-col items-center gap-1 shrink-0">
            <button
              onClick={() => (user ? upvote.mutate() : toast('Sign in to upvote', 'info'))}
              className={`p-1.5 rounded-lg transition-colors ${upvoted ? 'bg-accent/20 text-accent-soft' : 'text-slate-500 hover:bg-ink-700 hover:text-accent-soft'}`}
              title="Upvote"
            >
              <ArrowBigUp size={22} />
            </button>
            <span className="text-sm font-bold text-slate-300">{discussion.upvotes?.length || 0}</span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`chip text-[10px] ${CATEGORY_COLORS[discussion.category] || CATEGORY_COLORS.general}`}>
                {discussion.category}
              </span>
              {discussion.pinned && <span className="chip bg-accent/15 text-accent-soft text-[10px]">Pinned</span>}
              {discussion.locked && <span className="chip bg-rose-500/15 text-rose-300 text-[10px]"><Lock size={9} className="inline" /> Locked</span>}
              {gameSlug && (
                <Link to={`/games/${gameSlug}`} className="text-xs text-slate-500 hover:text-accent-soft">
                  game discussion
                </Link>
              )}
            </div>
            <h1 className="font-display text-xl font-bold text-white">{discussion.title}</h1>
            <div className="flex items-center gap-2 mt-3">
              <Link to={`/u/${author?.username}`}><Avatar user={author} size={28} /></Link>
              <Link to={`/u/${author?.username}`} className="text-sm text-slate-300 hover:text-accent-soft">
                {author?.displayName || author?.username}
              </Link>
              <span className="text-xs text-slate-500">· {timeAgo(discussion.createdAt)}</span>
            </div>
            <p className="mt-4 text-sm text-slate-200 whitespace-pre-wrap">{discussion.body}</p>
          </div>
        </div>
      </div>

      {/* Replies */}
      <div className="mt-6">
        <h2 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-1.5">
          <MessageSquare size={14} /> {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
        </h2>

        {replies.length === 0 ? (
          <p className="text-sm text-slate-600 py-4">No replies yet — be the first.</p>
        ) : (
          <div className="space-y-3">
            {replies.map((r) => (
              <div key={r._id} className="card p-4">
                <div className="flex items-center gap-2">
                  <Link to={`/u/${r.author?.username}`}><Avatar user={r.author} size={26} /></Link>
                  <Link to={`/u/${r.author?.username}`} className="text-sm font-medium text-slate-200 hover:text-accent-soft">
                    {r.author?.displayName || r.author?.username}
                  </Link>
                  <span className="text-xs text-slate-500">{timeAgo(r.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm text-slate-300 whitespace-pre-wrap">{r.body}</p>
                {user && (
                  <button
                    className="mt-2 text-xs text-slate-500 hover:text-accent-soft flex items-center gap-1"
                    onClick={() => upvoteReply.mutate(r._id)}
                  >
                    <ArrowBigUp size={13} /> {r.upvotes?.length || 0}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Reply form */}
        {discussion.locked ? (
          <p className="mt-6 text-sm text-slate-500 flex items-center gap-1.5"><Lock size={14} /> This discussion is locked — replies are closed.</p>
        ) : user ? (
          <div className="card p-4 mt-6">
            <textarea
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              rows={3}
              placeholder="Write a reply…"
              className="input resize-none"
              maxLength={4000}
            />
            <div className="flex justify-end mt-2">
              <button className="btn-primary" disabled={!replyBody.trim() || addReply.isPending} onClick={() => addReply.mutate()}>
                {addReply.isPending ? 'Posting…' : 'Reply'}
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-6 text-sm text-slate-500">
            <Link to="/login" className="text-accent-soft hover:underline">Sign in</Link> to join the discussion.
          </p>
        )}
      </div>
    </div>
  );
}
