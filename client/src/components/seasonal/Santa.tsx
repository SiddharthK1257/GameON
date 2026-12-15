import { useTheme } from '../../lib/theme';

/**
 * Lightweight animated Santa (pure SVG, no image assets) that pops into the
 * GameON News section. Entrance + gentle bob + waving arm via CSS classes in
 * index.css (.go-santa / .go-santa-wave) which respect prefers-reduced-motion.
 * Only rendered in Christmas theme; pointer-events disabled so it never
 * blocks news links/cards.
 */
export function SantaAnimation({ className = '' }: { className?: string }) {
  const theme = useTheme((s) => s.theme);
  if (theme !== 'christmas') return null;
  return (
    <svg
      viewBox="0 0 180 190"
      className={`go-santa pointer-events-none select-none ${className}`}
      role="img"
      aria-label="Santa Claus popping into GameON News"
    >
      {/* sack of gifts */}
      <g>
        <path d="M122 128c14-2 30 4 34 18 3 12-4 24-18 27h-34c-8-2-14-8-15-16-1-9 2-14 9-17 6-3 16-9 24-12z" fill="#8a5a2b" stroke="#6d4520" strokeWidth="2" />
        <rect x="118" y="122" width="26" height="8" rx="4" fill="#6d4520" />
        <rect x="100" y="132" width="18" height="14" rx="2" fill="#38bdf8" stroke="#0369a1" strokeWidth="1.5" />
        <path d="M109 132v14M101 139h16" stroke="#e0f2fe" strokeWidth="2" />
        <rect x="126" y="138" width="15" height="12" rx="2" fill="#f472b6" stroke="#be185d" strokeWidth="1.5" />
        <path d="M133 138v12" stroke="#fce7f3" strokeWidth="2" />
      </g>
      {/* body */}
      <path d="M52 96c0-16 12-26 28-26s28 10 28 26v46c0 14-10 24-28 24s-28-10-28-24z" fill="#dc2626" stroke="#991b1b" strokeWidth="2" />
      <path d="M80 96v70" stroke="#7f1d1d" strokeWidth="3" />
      <rect x="64" y="122" width="32" height="11" rx="2" fill="#fbbf24" stroke="#92400e" strokeWidth="1.5" />
      <rect x="74" y="124" width="12" height="7" fill="#92400e" />
      <path d="M80 70v26" stroke="#fecaca" strokeWidth="7" strokeLinecap="round" />
      {/* static arm */}
      <path d="M54 102c-10 6-16 14-17 24" stroke="#dc2626" strokeWidth="13" strokeLinecap="round" fill="none" />
      <circle cx="37" cy="128" r="7" fill="#ffedd5" stroke="#fed7aa" strokeWidth="1.5" />
      {/* waving arm */}
      <g className="go-santa-wave">
        <path d="M106 100c10-8 18-16 22-27" stroke="#dc2626" strokeWidth="13" strokeLinecap="round" fill="none" />
        <circle cx="129" cy="70" r="8" fill="#ffedd5" stroke="#fed7aa" strokeWidth="1.5" />
      </g>
      {/* head */}
      <circle cx="80" cy="52" r="26" fill="#ffedd5" />
      <ellipse cx="80" cy="64" rx="20" ry="17" fill="#ffffff" />
      <ellipse cx="80" cy="74" rx="13" ry="11" fill="#f8fafc" />
      {/* eyes + nose + cheeks */}
      <circle cx="71" cy="50" r="2.6" fill="#1e293b" />
      <circle cx="89" cy="50" r="2.6" fill="#1e293b" />
      <circle cx="80" cy="57" r="4" fill="#fda4af" />
      <ellipse cx="66" cy="58" rx="4.5" ry="3" fill="#fecdd3" opacity="0.85" />
      <ellipse cx="94" cy="58" rx="4.5" ry="3" fill="#fecdd3" opacity="0.85" />
      {/* moustache */}
      <path d="M68 66c4-3 9-2 12 1 3-3 8-4 12-1-2 4-14 6-24 0z" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="1" />
      {/* hat */}
      <path d="M54 42c2-16 14-25 28-24 10 1 17 6 22 14l16 4c3 8-3 14-10 13-4-1-8-4-10-8-8 5-34 7-46 1z" fill="#dc2626" stroke="#991b1b" strokeWidth="2" />
      <path d="M52 40c10-6 46-6 56 0v8c-14 6-42 6-56 0z" fill="#ffffff" />
      <circle cx="121" cy="39" r="8" fill="#ffffff" stroke="#e2e8f0" strokeWidth="1.5" />
      {/* sparkles */}
      <path d="M30 38l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fde68a" />
      <path d="M142 92l1.6 5 5 1.6-5 1.6-1.6 5-1.6-5-5-1.6 5-1.6z" fill="#fde68a" />
    </svg>
  );
}
