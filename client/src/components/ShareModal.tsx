import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Link2, Check, Mail, Send, MessageCircle, Share2, Facebook, Twitter } from 'lucide-react';
import { useToast } from '../App';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  url: string;
  text?: string;
}

/** Polished game sharing: copy link, social networks, email, Web Share API. */
export function ShareModal({ open, onClose, title, url, text }: Props) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const canNativeShare = typeof navigator !== 'undefined' && 'share' in navigator;

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    if (open) window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const shareText = text || `Check out "${title}" on GameON`;
  const encUrl = encodeURIComponent(url);
  const encText = encodeURIComponent(shareText);

  const openWin = (href: string) => {
    window.open(href, '_blank', 'noopener,noreferrer,width=640,height=560');
  };

  const copy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement('textarea');
        ta.value = url;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopied(true);
      toast('Game link copied to clipboard', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast('Could not copy — copy the link manually: ' + url, 'error');
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title, text: shareText, url });
      onClose();
    } catch { /* user cancelled — fine */ }
  };

  const networks = [
    { label: 'WhatsApp', icon: MessageCircle, cls: 'text-green-400', href: `https://wa.me/?text=${encText}%20${encUrl}` },
    { label: 'Facebook', icon: Facebook, cls: 'text-blue-400', href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}` },
    { label: 'X (Twitter)', icon: Twitter, cls: 'text-slate-200', href: `https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}` },
    { label: 'Telegram', icon: Send, cls: 'text-sky-400', href: `https://t.me/share/url?url=${encUrl}&text=${encText}` },
    { label: 'Reddit', icon: MessageCircle, cls: 'text-orange-400', href: `https://www.reddit.com/submit?url=${encUrl}&title=${encText}` },
    { label: 'Email', icon: Mail, cls: 'text-amber-400', href: `mailto:?subject=${encText}&body=${encText}%0A%0A${encUrl}` },
  ];

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-[120] grid place-items-center p-4 bg-ink-950/70 backdrop-blur-sm"
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose}
        role="dialog" aria-modal="true" aria-label={`Share ${title}`}
      >
        <motion.div
          className="card w-full max-w-md p-5 shadow-card"
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ type: 'spring', damping: 26, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between mb-1">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Share2 size={18} className="text-accent-soft" /> Share Game
            </h3>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-ink-700" aria-label="Close share dialog">
              <X size={17} />
            </button>
          </div>
          <p className="text-sm text-slate-400 truncate">{title}</p>

          {/* copy link */}
          <div className="mt-4 flex gap-2">
            <input readOnly value={url} className="input flex-1 text-xs" aria-label="Game link" onFocus={(e) => e.target.select()} />
            <button className="btn-primary text-xs shrink-0" onClick={copy}>
              {copied ? <><Check size={13} /> Copied!</> : <><Link2 size={13} /> Copy Link</>}
            </button>
          </div>

          {/* networks */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {networks.map((n) => (
              <button
                key={n.label}
                onClick={() => openWin(n.href)}
                className="flex flex-col items-center gap-1.5 rounded-xl border border-ink-600 bg-ink-800 px-2 py-3 text-xs text-slate-300 hover:border-accent/60 hover:text-white transition-colors"
              >
                <n.icon size={19} className={n.cls} />
                {n.label}
              </button>
            ))}
          </div>

          {canNativeShare && (
            <button className="btn-secondary w-full mt-3 text-sm" onClick={nativeShare}>
              <Share2 size={14} /> More options (device share)
            </button>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
