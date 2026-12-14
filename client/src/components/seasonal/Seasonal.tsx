import { useEffect, useMemo, useRef } from 'react';
import { useTheme } from '../../lib/theme';

// Subtle falling snow — a single fixed canvas behind the UI. Count scales with
// viewport area and is capped so phones stay at 60fps. Respects
// prefers-reduced-motion (renders one static frame, no animation loop).
export function SnowLayer() {
  const theme = useTheme((s) => s.theme);
  const enabled = useTheme((s) => s.snowEnabled);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const active = theme === 'christmas' && enabled;

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let w = 0;
    let h = 0;
    const DPR = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * DPR;
      canvas.height = h * DPR;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = Math.min(Math.floor((w * h) / 22000), 90);
    const flakes = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 2.2,
      speed: 0.3 + Math.random() * 0.7,
      drift: (Math.random() - 0.5) * 0.4,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.25 + Math.random() * 0.45,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(235, 242, 255, ${f.opacity})`;
        ctx.fill();
      }
    };

    const step = () => {
      for (const f of flakes) {
        f.phase += 0.008;
        f.y += f.speed;
        f.x += f.drift + Math.sin(f.phase) * 0.25;
        if (f.y > h + 4) {
          f.y = -4;
          f.x = Math.random() * w;
        }
        if (f.x < -4) f.x = w + 4;
        if (f.x > w + 4) f.x = -4;
      }
      draw();
      raf = requestAnimationFrame(step);
    };

    if (reduced) {
      draw(); // static flakes, no motion
    } else {
      raf = requestAnimationFrame(step);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [active]);

  if (!active) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="fixed inset-0 z-[5] pointer-events-none"
      style={{ mixBlendMode: 'screen' }}
    />
  );
}

// Winter gradient wash + string-light garland shown only in Christmas theme.
export function SeasonalDecor() {
  const theme = useTheme((s) => s.theme);
  const lights = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        left: `${(i / 27) * 100}%`,
        color: ['#f472b6', '#34d399', '#38bdf8', '#fbbf24', '#a78bfa'][i % 5],
        delay: `${(i % 7) * 0.35}s`,
      })),
    [],
  );

  if (theme !== 'christmas') return null;
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-0 pointer-events-none seasonal-wash" />
      <div aria-hidden className="fixed top-0 left-0 right-0 z-[6] pointer-events-none h-6 overflow-hidden">
        <svg className="absolute top-0 left-0 w-full h-6" preserveAspectRatio="none" viewBox="0 0 1200 24">
          <path d="M0 6 Q 37.5 20 75 6 T 150 6 T 225 6 T 300 6 T 375 6 T 450 6 T 525 6 T 600 6 T 675 6 T 750 6 T 825 6 T 900 6 T 975 6 T 1050 6 T 1125 6 T 1200 6" fill="none" stroke="rgba(148,163,184,0.35)" strokeWidth="1.5" />
        </svg>
        {lights.map((l, i) => (
          <span
            key={i}
            className="absolute top-3 w-1.5 h-2.5 rounded-b-full twinkle"
            style={{ left: l.left, background: l.color, boxShadow: `0 0 6px 1px ${l.color}`, animationDelay: l.delay }}
          />
        ))}
      </div>
    </>
  );
}
