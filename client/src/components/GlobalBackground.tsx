import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';

/**
 * Global futuristic background — rendered once in App.tsx, behind every page.
 * Purely decorative fixed layers (gradient field, faint grid, ambient orbs).
 * Content sits above it; pointer-events are disabled so nothing is blocked.
 * Respects prefers-reduced-motion via the .go-* CSS rules.
 */
export function GlobalBackground() {
  return (
    <div className="go-bg-root" aria-hidden="true">
      <div className="go-grid-layer" />
      <div className="go-glow-orb go-glow-orb--a" />
      <div className="go-glow-orb go-glow-orb--b" />
      <div className="go-glow-orb go-glow-orb--c" />
    </div>
  );
}

/**
 * Steam-style category artwork card. The genre's real game artwork fills the
 * card; the name sits on a dark gradient over it. No letters, no icon boxes.
 */
export function CategoryArtCard({
  slug,
  name,
  cover,
  gameCount,
  to,
  className = '',
}: {
  slug: string | string[];
  name: string;
  cover?: string;
  gameCount?: number;
  to: string;
  className?: string;
}) {
  // track the image independently of the data so a failed load falls back
  // gracefully instead of leaving a blank box (state resets when cover changes)
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const showImage = !!cover && !failed;

  useEffect(() => {
    setFailed(false);
    const el = imgRef.current;
    setLoaded(!!(el && el.complete && el.naturalWidth > 0));
  }, [cover]);

  return (
    <Link to={to} className={`go-cat-card group aspect-[16/9] ${className}`}>
      {/* base field under everything so a missing/loading/failed image never shows an empty box */}
      <div className="absolute inset-0 bg-gradient-to-br from-ink-800 via-ink-850 to-ink-900" />
      {showImage && (
        <img
          key={cover}
          ref={imgRef}
          src={cover}
          alt={`${name} games`}
          loading="lazy"
          decoding="async"
          className={loaded ? 'opacity-100' : 'opacity-0'}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
      <div className="go-cat-overlay" />
      <div className="go-cat-name">
        <span className="font-display text-sm sm:text-base">{name}</span>
        {typeof gameCount === 'number' && gameCount > 0 && (
          <span className="block text-[11px] font-normal text-slate-400">{gameCount} games</span>
        )}
      </div>
    </Link>
  );
}
