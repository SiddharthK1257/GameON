const DEFAULT_ORIGINS = [
  'http://localhost:5173',
  'https://game-on-three-rho.vercel.app',
];

export function getAllowedOrigins() {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return [...new Set([...DEFAULT_ORIGINS, ...configured])];
}
