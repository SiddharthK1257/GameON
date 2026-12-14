import { useEffect, useRef } from 'react';
import { useReducedMotion } from 'framer-motion';

let dashLibPromise: Promise<any> | null = null;
function loadDash() {
  dashLibPromise ||= import('dashjs').then((m) => (m as any).default ?? m);
  return dashLibPromise;
}

type Props = {
  /** Direct video file (mp4/webm) or a DASH .mpd manifest URL */
  src: string;
  poster?: string;
  autoPlay?: boolean;
  muted?: boolean;
  controls?: boolean;
  className?: string;
  onEnded?: () => void;
  onError?: () => void;
};

/**
 * Plays a game trailer. Steam serves trailers as DASH manifests (.mpd), which
 * browsers can't play natively — those go through dash.js. Direct files (mp4,
 * webm) play through the native <video> element. Loads dash.js lazily, only
 * when a DASH trailer is actually played.
 */
export function TrailerPlayer({
  src, poster, autoPlay = true, muted = false, controls = true, className, onEnded, onError,
}: Props) {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const isDash = /\.mpd(\?|$)/.test(src);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (!isDash) return; // native playback, nothing to wire up

    let player: any;
    let cancelled = false;
    loadDash().then((dashjs) => {
      if (cancelled) return;
      player = dashjs.MediaPlayer().create();
      player.initialize(video, src, autoPlay);
      player.on('error', () => onError?.());
    }).catch(() => onError?.());

    return () => {
      cancelled = true;
      try { player?.reset?.(); } catch { /* already torn down */ }
    };
  }, [src, isDash, autoPlay, onError]);

  return (
    <video
      ref={ref}
      src={isDash ? undefined : src}
      poster={poster}
      autoPlay={autoPlay && !reduced}
      muted={muted}
      controls={controls}
      playsInline
      className={className}
      onEnded={onEnded}
      onError={onError}
    />
  );
}
