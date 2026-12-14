import { create } from 'zustand';

export type ThemeName = 'default' | 'christmas';

interface ThemeState {
  theme: ThemeName;
  snowEnabled: boolean;
  setTheme: (t: ThemeName) => void;
  setSnow: (v: boolean) => void;
}

// Persisted in localStorage — per-browser preference, applied on load.
// It only changes decoration (accents, snow, gradients); layout and
// readability stay identical in both themes.
function load(): { theme: ThemeName; snowEnabled: boolean } {
  try {
    const t = localStorage.getItem('gameon.theme');
    const s = localStorage.getItem('gameon.snow');
    return {
      theme: t === 'christmas' ? 'christmas' : 'default',
      snowEnabled: s !== 'off',
    };
  } catch {
    return { theme: 'default', snowEnabled: true };
  }
}

const saved = load();

export const useTheme = create<ThemeState>((set) => ({
  theme: saved.theme,
  snowEnabled: saved.snowEnabled,
  setTheme: (t) => {
    try {
      localStorage.setItem('gameon.theme', t);
    } catch { /* private mode */ }
    set({ theme: t });
  },
  setSnow: (v) => {
    try {
      localStorage.setItem('gameon.snow', v ? 'on' : 'off');
    } catch { /* private mode */ }
    set({ snowEnabled: v });
  },
}));
