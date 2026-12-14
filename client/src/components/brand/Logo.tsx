// GameON brand logo — original vector mark: a hexagonal badge with a
// controller-inspired "power/ON" glyph and the wordmark. Pure SVG so it scales
// from favicon to hero size with no raster assets.

export function LogoMark({ size = 32, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden>
      <defs>
        <linearGradient id="gm-body" x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a78bfa" />
          <stop offset="0.55" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      {/* rounded hexagon badge */}
      <path
        d="M32 3.5 56.5 17v30L32 60.5 7.5 47V17L32 3.5Z"
        fill="url(#gm-body)"
        stroke="rgba(255,255,255,0.35)"
        strokeWidth="1.5"
      />
      {/* controller silhouette: dpad left, action buttons right, body bar */}
      <rect x="14" y="27" width="36" height="14" rx="7" fill="#0c0d12" opacity="0.85" />
      <path d="M20 30h2.6v2.7H25.4v2.6h-2.8V38H20v-2.7h-2.7v-2.6H20V30Z" fill="#e9d5ff" />
      <circle cx="41.5" cy="30.8" r="2" fill="#f472b6" />
      <circle cx="45.8" cy="34" r="2" fill="#38bdf8" />
      <circle cx="41.5" cy="37.2" r="2" fill="#34d399" />
      <circle cx="37.2" cy="34" r="2" fill="#fbbf24" />
      {/* power stem — the "ON" cue */}
      <path d="M32 12v9" stroke="#f8fafc" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M25.5 15.5a9 9 0 1 0 13 0" stroke="#f8fafc" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({
  size = 30,
  withWordmark = true,
  className = '',
}: {
  size?: number;
  withWordmark?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      {withWordmark && (
        <span className="font-display font-bold tracking-tight text-white" style={{ fontSize: size * 0.62 }}>
          Game<span className="text-accent-soft">ON</span>
        </span>
      )}
    </span>
  );
}
