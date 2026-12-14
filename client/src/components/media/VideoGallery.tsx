import { useEffect, useState } from 'react';
import { Play, Maximize2, Volume2, VolumeX, X, ChevronLeft, ChevronRight } from 'lucide-react';

export interface GameVideo {
  title: string;
  youtubeId: string;
  kind?: string;
  channel?: string;
}

/**
 * Official video gallery for a game. Only publisher/developer YouTube embeds
 * (privacy-enhanced nocookie domain) are rendered — the gallery mounts an
 * iframe only after the user picks a video, so nothing loads eagerly.
 * Fullscreen uses the browser Fullscreen API on the embed container.
 */
export function VideoGallery({ videos, poster }: { videos: GameVideo[]; poster?: string }) {
  const [active, setActive] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);

  if (!videos.length) return null;
  const featured = videos[0];

  const goFullscreen = () => {
    const el = document.getElementById('go-video-stage');
    if (el?.requestFullscreen) el.requestFullscreen().catch(() => { /* denied — no-op */ });
  };

  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-white mb-3">Videos <span className="text-slate-500 font-normal text-sm">— official trailers & gameplay</span></h2>

      {/* featured player */}
      <div className="rounded-xl overflow-hidden border border-ink-700 bg-black relative group">
        <div className="aspect-video">
          {active === null ? (
            <button
              onClick={() => setActive(0)}
              className="w-full h-full relative block"
              aria-label={`Play ${featured.title}`}
            >
              {poster ? (
                <img src={poster} alt="" className="w-full h-full object-cover opacity-70" loading="lazy" />
              ) : (
                <img src={`https://i.ytimg.com/vi/${featured.youtubeId}/hqdefault.jpg`} alt="" className="w-full h-full object-cover opacity-70" loading="lazy" />
              )}
              <span className="absolute inset-0 grid place-items-center">
                <span className="p-4 rounded-full bg-accent/95 text-white shadow-glow group-hover:scale-105 transition-transform">
                  <Play size={28} fill="currentColor" />
                </span>
              </span>
              <span className="absolute bottom-3 left-3 text-sm font-semibold text-white drop-shadow">
                {featured.title} <span className="text-slate-400 font-normal">· {featured.channel}</span>
              </span>
            </button>
          ) : (
            <div id="go-video-stage" className="w-full h-full bg-black">
              <iframe
                key={`${videos[active].youtubeId}-${muted}`}
                src={`https://www.youtube-nocookie.com/embed/${videos[active].youtubeId}?autoplay=1&rel=0&modestbranding=1${muted ? '&mute=1' : ''}`}
                title={videos[active].title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
          )}
        </div>
        {/* playback controls bar */}
        {active !== null && (
          <div className="absolute bottom-0 inset-x-0 flex items-center gap-2 px-3 py-2 bg-gradient-to-t from-black/85 to-transparent">
            <span className="text-xs text-slate-300 truncate flex-1">{videos[active].title}</span>
            <button onClick={() => setMuted((m) => !m)} className="p-1.5 rounded-md text-slate-300 hover:text-white bg-ink-900/70" title={muted ? 'Unmute' : 'Mute'}>
              {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
            <button onClick={goFullscreen} className="p-1.5 rounded-md text-slate-300 hover:text-white bg-ink-900/70" title="Fullscreen">
              <Maximize2 size={15} />
            </button>
            <button onClick={() => setActive(null)} className="p-1.5 rounded-md text-slate-300 hover:text-white bg-ink-900/70" title="Close player">
              <X size={15} />
            </button>
          </div>
        )}
      </div>

      {/* thumbnails strip */}
      {videos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {videos.map((v, i) => (
            <button
              key={v.youtubeId}
              onClick={() => setActive(i)}
              className={`shrink-0 w-40 rounded-md overflow-hidden border-2 text-left ${active === i ? 'border-accent' : 'border-transparent opacity-75 hover:opacity-100'}`}
            >
              <div className="relative aspect-video bg-ink-800">
                <img src={`https://i.ytimg.com/vi/${v.youtubeId}/mqdefault.jpg`} alt={v.title} className="w-full h-full object-cover" loading="lazy" />
                <span className="absolute inset-0 grid place-items-center bg-black/25">
                  <Play size={16} className="text-white" fill="currentColor" />
                </span>
              </div>
              <p className="px-1.5 py-1 text-[11px] text-slate-300 truncate">{v.title}</p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * Screenshot gallery with click-to-open lightbox: fullscreen overlay,
 * prev/next navigation, keyboard arrows and Escape to close.
 */
export function ScreenshotGallery({ shots, title }: { shots: { url: string }[]; title: string }) {
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? null : (i + 1) % shots.length));
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? null : (i - 1 + shots.length) % shots.length));
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, shots.length]);

  if (!shots.length) return null;

  return (
    <section className="mt-8">
      <h2 className="font-display text-lg font-bold text-white mb-3">Screenshots <span className="text-slate-500 font-normal text-sm">({shots.length})</span></h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {shots.map((s, i) => (
          <button
            key={i}
            onClick={() => setOpen(i)}
            className="group relative aspect-video rounded-lg overflow-hidden border border-ink-700 hover:border-accent/60 transition-colors"
          >
            <img src={s.url} alt={`${title} screenshot ${i + 1}`} loading="lazy"
              className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300" />
            <span className="absolute inset-0 bg-ink-950/0 group-hover:bg-ink-950/20 transition-colors" />
          </button>
        ))}
      </div>

      {open !== null && (
        <div className="go-lightbox fixed inset-0 z-[120] bg-black/93 flex items-center justify-center" onClick={() => setOpen(null)}>
          <button className="absolute top-4 right-4 p-2 rounded-full bg-ink-900/80 text-white hover:bg-ink-700" onClick={() => setOpen(null)} aria-label="Close">
            <X size={20} />
          </button>
          <button
            className="absolute left-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-ink-900/80 text-white hover:bg-ink-700"
            onClick={(e) => { e.stopPropagation(); setOpen((open - 1 + shots.length) % shots.length); }}
            aria-label="Previous screenshot"
          >
            <ChevronLeft size={22} />
          </button>
          <img
            key={shots[open].url}
            src={shots[open].url}
            alt={`${title} screenshot ${open + 1}`}
            className="go-lightbox max-w-[94vw] max-h-[88vh] object-contain rounded-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            className="absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-ink-900/80 text-white hover:bg-ink-700"
            onClick={(e) => { e.stopPropagation(); setOpen((open + 1) % shots.length); }}
            aria-label="Next screenshot"
          >
            <ChevronRight size={22} />
          </button>
          <span className="absolute bottom-4 text-xs text-slate-400">{open + 1} / {shots.length} — {title}</span>
        </div>
      )}
    </section>
  );
}
