/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#07070b',
          900: '#0c0d12',
          850: '#111319',
          800: '#16181f',
          700: '#1e212b',
          600: '#2a2e3a',
        },
        accent: {
          DEFAULT: '#8b5cf6',
          soft: '#a78bfa',
          dim: '#7c3aed',
        },
        neon: {
          blue: '#38bdf8',
          pink: '#f472b6',
          green: '#34d399',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(139, 92, 246, 0.35)',
        card: '0 4px 24px rgba(0,0,0,0.4)',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        fadeUp: 'fadeUp 0.4s ease-out both',
      },
    },
  },
  plugins: [],
};
