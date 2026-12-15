import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { LogoMark } from '../brand/Logo';

// Session intro: logo reveal + particles, shown once per browser session
// (sessionStorage flag). Skipped entirely for reduced-motion users and while
// the app is still fetching the session — the animation doubles as the
// "essential content loading" state.
export function IntroOverlay({ ready }: { ready: boolean }) {
  const reduced = useReducedMotion();
  const [show, setShow] = useState(() => {
    try {
      return sessionStorage.getItem('gameon.intro') !== 'done';
    } catch {
      return true;
    }
  });

  // don't render anything once session flag is set
  if (!show) return null;

  return (
    <AnimatePresence>
      <IntroInner
        key="intro"
        ready={ready}
        reduced={!!reduced}
        onDone={() => {
          try {
            sessionStorage.setItem('gameon.intro', 'done');
          } catch { /* private mode */ }
          setShow(false);
        }}
      />
    </AnimatePresence>
  );
}

function IntroInner({
  ready,
  reduced,
  onDone,
}: {
  ready: boolean;
  reduced: boolean;
  onDone: () => void;
}) {
  const [minTimePassed, setMinTimePassed] = useState(reduced);

  useEffect(() => {
    // NOTE: pass a closure — setTimeout would invoke the setter with an
    // implicit `undefined` argument, leaving the flag falsy forever.
    const t = setTimeout(() => setMinTimePassed(true), reduced ? 0 : 2100);
    return () => clearTimeout(t);
  }, [reduced]);

  // failsafe: never trap the user on the intro, even if the session
  // fetch hangs (slow network, backend down, etc.)
  useEffect(() => {
    const t = setTimeout(onDone, reduced ? 800 : 8000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leave = () => {
    // animate out as soon as both the minimum brand moment passed and the
    // app underneath has its session data
    if (ready && minTimePassed) onDone();
  };

  useEffect(() => {
    leave();
  });

  const particles = Array.from({ length: 26 }, (_, i) => ({
    x: (Math.random() - 0.5) * 700,
    y: -80 - Math.random() * 500,
    size: 1.5 + Math.random() * 2.5,
    delay: Math.random() * 1.2,
    duration: 2 + Math.random() * 1.6,
    hue: ['#a78bfa', '#38bdf8', '#e9d5ff'][i % 3],
  }));

  return (
    <motion.div
      className="fixed inset-0 z-[200] grid place-items-center bg-ink-950 overflow-hidden"
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: reduced ? 0 : 0.55, ease: 'easeInOut' }}
      aria-label="GameON is starting"
    >
      {/* neon particles */}
      {!reduced && (
        <div className="absolute inset-0 overflow-hidden" aria-hidden>
          {particles.map((p, i) => (
            <motion.span
              key={i}
              className="absolute rounded-full"
              style={{
                width: p.size,
                height: p.size,
                left: `calc(50% + ${p.x / 2}px)`,
                top: '55%',
                background: p.hue,
                boxShadow: `0 0 ${p.size * 3}px ${p.hue}`,
              }}
              initial={{ opacity: 0, y: 0 }}
              animate={{ opacity: [0, 0.8, 0], y: p.y }}
              transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: 'linear' }}
            />
          ))}
        </div>
      )}

      {/* radial neon glow */}
      <motion.div
        aria-hidden
        className="absolute w-[520px] h-[520px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.22) 0%, rgba(56,189,248,0.08) 45%, transparent 70%)' }}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduced ? 0 : 1.4, ease: 'easeOut' }}
      />

      <div className="relative flex flex-col items-center">
        <motion.div
          initial={reduced ? false : { scale: 0.4, opacity: 0, rotate: -8 }}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: reduced ? 0 : 0.9, ease: [0.16, 1, 0.3, 1] }}
        >
          <LogoMark size={110} className="drop-shadow-[0_0_35px_rgba(139,92,246,0.55)]" />
        </motion.div>

        <motion.h1
          className="mt-6 font-display font-bold text-5xl md:text-6xl tracking-tight text-white overflow-hidden"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduced ? 0 : 0.55, duration: 0.4 }}
        >
          <motion.span
            className="inline-block"
            initial={reduced ? false : { y: '110%' }}
            animate={{ y: 0 }}
            transition={{ delay: reduced ? 0 : 0.55, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          >
            Game<span className="text-accent-soft">ON</span>
          </motion.span>
        </motion.h1>

        <motion.p
          className="mt-3 text-xs tracking-[0.35em] uppercase text-slate-500"
          initial={reduced ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduced ? 0 : 1.1, duration: 0.5 }}
        >
          Your games. Your store.
        </motion.p>

        {/* loading bar — reflects the real app readiness gate */}
        <motion.div
          className="mt-8 h-0.5 w-44 rounded-full bg-ink-700 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: reduced ? 0 : 1.2 }}
        >
          <motion.div
            className="h-full bg-gradient-to-r from-accent to-neon-blue"
            initial={{ width: '8%' }}
            animate={{ width: ready ? '100%' : '70%' }}
            transition={{ duration: ready ? 0.35 : 1.6, ease: 'easeOut' }}
          />
        </motion.div>
      </div>
    </motion.div>
  );
}
