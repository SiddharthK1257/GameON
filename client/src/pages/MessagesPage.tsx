import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Send, ImagePlus, Users } from 'lucide-react';
import { api, mediaUrl, getErrorMessage, timeAgo } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getSocket } from '../lib/socket';
import { useToast } from '../App';
import { Avatar } from '../components/UserMenu';
import { Loading } from '../components/layout';
import type { Conversation, ChatMessage } from '../lib/types';

export default function MessagesPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: () => api.get('/messages/conversations').then((r) => r.data),
  });
  const conversations: Conversation[] = data?.conversations || [];
  const active = conversations.find((c) => c.id === conversationId);

  const [onlineIds, setOnlineIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    const s = getSocket();
    const onPresence = (ids: string[]) => setOnlineIds(new Set(ids));
    s.on('presence:sync', onPresence);
    return () => { s.off('presence:sync', onPresence); };
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 animate-fadeUp">
      <h1 className="font-display text-2xl font-bold text-white mb-4">Messages</h1>
      <div className="card overflow-hidden grid md:grid-cols-[280px_1fr] h-[70vh]">
        {/* conversation list */}
        <div className={`border-r border-ink-700 overflow-y-auto ${conversationId ? 'hidden md:block' : ''}`}>
          {isLoading ? <Loading /> : conversations.length === 0 ? (
            <p className="p-4 text-sm text-slate-500">No conversations yet. Start one from a friend's profile or the Friends page.</p>
          ) : (
            conversations.map((c) => {
              const other = c.participants[0];
              const online = other && (onlineIds.has(String((other as any)._id || other.id)) || other.online);
              return (
                <Link
                  key={c.id}
                  to={`/messages/${c.id}`}
                  className={`flex items-center gap-3 px-3 py-3 border-b border-ink-800 hover:bg-ink-800 ${c.id === conversationId ? 'bg-ink-800' : ''}`}
                >
                  <div className="relative shrink-0">
                    {c.type === 'group'
                      ? <div className="w-10 h-10 rounded-full bg-ink-700 grid place-items-center"><Users size={16} className="text-slate-400" /></div>
                      : <Avatar user={other} size={40} />}
                    {online && <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-neon-green border-2 border-ink-850" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-100 truncate">{c.name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {c.lastMessage ? `${c.lastMessage.body || '[image]'}` : 'Say hello…'}
                    </p>
                  </div>
                  {c.lastMessage && <span className="text-[10px] text-slate-600 shrink-0">{timeAgo(c.lastMessage.createdAt)}</span>}
                </Link>
              );
            })
          )}
        </div>

        {/* chat panel */}
        {conversationId && active ? (
          <ChatPanel key={conversationId} conversation={active} meId={user!.id} onlineIds={onlineIds} />
        ) : (
          <div className={`hidden md:grid place-items-center text-slate-600 text-sm ${conversationId ? '' : ''}`}>
            <p>Select a conversation</p>
          </div>
        )}
      </div>
    </div>
  );
}

function ChatPanel({ conversation, meId, onlineIds }: { conversation: Conversation; meId: string; onlineIds: Set<string> }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [text, setText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [typing, setTyping] = useState<string | null>(null);
  const [sendingImage, setSendingImage] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data: convData, refetch } = useQuery({
    queryKey: ['conversation', conversation.id],
    queryFn: () => api.get(`/messages/conversations/${conversation.id}`).then((r) => r.data),
  });

  useEffect(() => {
    if (convData?.messages) setMessages(convData.messages);
  }, [convData]);

  // join room + realtime listeners
  useEffect(() => {
    const s = getSocket();
    s.emit('conversation:join', conversation.id);
    s.emit('typing:stop', { conversationId: conversation.id });

    const onMsg = (msg: ChatMessage) => {
      if (msg.conversation !== conversation.id) return;
      setMessages((m) => (m.some((x) => x._id === msg._id) ? m : [...m, msg]));
      qc.invalidateQueries({ queryKey: ['conversations'] });
      api.post(`/messages/conversations/${conversation.id}/read`).catch(() => {});
    };
    const onTyping = ({ conversationId, userId, typing: t }: any) => {
      if (conversationId !== conversation.id || userId === meId) return;
      const u = conversation.participants.find((p) => String((p as any)._id || p.id) === userId);
      setTyping(t && u ? `${u.displayName || u.username} is typing…` : null);
    };
    s.on('message:new', onMsg);
    s.on('typing', onTyping);

    api.post(`/messages/conversations/${conversation.id}/read`).catch(() => {});
    return () => {
      s.emit('conversation:leave', conversation.id);
      s.off('message:new', onMsg);
      s.off('typing', onTyping);
    };
  }, [conversation.id, conversation.participants, meId, qc]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing]);

  const send = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    try {
      const { data: msg } = await api.post(`/messages/conversations/${conversation.id}/messages`, { body });
      setMessages((m) => (m.some((x) => x._id === msg.message._id) ? m : [...m, msg.message]));
      qc.invalidateQueries({ queryKey: ['conversations'] });
    } catch (e) {
      toast(getErrorMessage(e), 'error');
      setText(body);
    }
  };

  const sendImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSendingImage(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data: msg } = await api.post(`/messages/conversations/${conversation.id}/messages/image`, fd);
      setMessages((m) => [...m, msg.message]);
      qc.invalidateQueries({ queryKey: ['conversations'] });
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setSendingImage(false);
    }
  };

  const onType = () => {
    const s = getSocket();
    s.emit('typing:start', { conversationId: conversation.id });
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => s.emit('typing:stop', { conversationId: conversation.id }), 1500);
  };

  const other = conversation.participants[0];
  const otherOnline = other && (onlineIds.has(String((other as any)._id || other.id)) || other.online);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-3 border-b border-ink-700">
        <Link to="/messages" className="md:hidden p-1 text-slate-400"><ArrowLeft size={18} /></Link>
        {conversation.type === 'group'
          ? <div className="w-9 h-9 rounded-full bg-ink-700 grid place-items-center"><Users size={15} className="text-slate-400" /></div>
          : <Avatar user={other} size={36} />}
        <div>
          <p className="text-sm font-semibold text-slate-100">{conversation.name}</p>
          <p className="text-xs text-slate-500">
            {conversation.type === 'group'
              ? `${conversation.participants.length + 1} members`
              : otherOnline ? <span className="text-neon-green">Online</span> : 'Offline'}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {messages.map((m) => {
          const sender = typeof m.sender === 'string' ? null : m.sender;
          const mine = (sender && (sender as any).id === meId) || (sender && (sender as any)._id === meId);
          return (
            <div key={m._id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[75%] rounded-xl px-3 py-2 ${mine ? 'bg-accent text-white' : 'bg-ink-700 text-slate-200'}`}>
                {!mine && conversation.type === 'group' && (
                  <p className="text-[10px] font-semibold opacity-70 mb-0.5">{sender?.displayName || sender?.username}</p>
                )}
                {m.image
                  ? <img src={mediaUrl(m.image)} alt="" className="rounded-lg max-w-60" />
                  : <p className="text-sm whitespace-pre-line break-words">{m.body}</p>}
                <p className={`text-[10px] mt-0.5 text-right ${mine ? 'text-white/60' : 'text-slate-500'}`}>
                  {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  {mine && m.readBy?.length > 1 && ' ✓✓'}
                </p>
              </div>
            </div>
          );
        })}
        {typing && <p className="text-xs text-slate-500 italic px-2">{typing}</p>}
        <div ref={bottomRef} />
      </div>

      <div className="flex items-center gap-2 px-3 py-2.5 border-t border-ink-700">
        <label className="btn-ghost p-2 cursor-pointer" title="Send image">
          <ImagePlus size={17} />
          <input type="file" accept="image/*" hidden onChange={sendImage} disabled={sendingImage} />
        </label>
        <input
          value={text}
          onChange={(e) => { setText(e.target.value); onType(); }}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
          placeholder="Type a message…"
          className="input flex-1"
        />
        <button className="btn-primary p-2.5" onClick={send} disabled={!text.trim()}>
          <Send size={16} />
        </button>
      </div>
    </div>
  );
}
