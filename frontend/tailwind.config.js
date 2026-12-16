import typography from '@tailwindcss/typography'

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        'sc-dark': '#0d1b2a',
        'sc-darker': '#09131f',
        'sc-panel': '#132238',
        'sc-border': '#2a4a6b',
        'sc-accent': '#22d3ee',
        'sc-accent2': '#5b9bd5',
        'sc-warn': '#f5a623',
        'sc-danger': '#ef4444',
        'sc-success': '#2ec4b6',
        'sc-lti': '#a78bfa',
        'sc-melt': '#f0c674',
        // Showroom semantic tokens (UX overhaul plan 01) — values live in
        // src/styles/tokens.css per data-theme. Rebuilt pages use only these.
        surface: {
          page: 'var(--bg-page)',
          card: 'var(--bg-card)',
          raised: 'var(--bg-raised)',
          floor: 'var(--bg-floor)',
        },
        ink: {
          DEFAULT: 'var(--ink)',
          muted: 'var(--ink-muted)',
        },
        line: 'var(--line)',
        accent: 'var(--accent)',
        rarity: {
          common: 'var(--rarity-common)',
          uncommon: 'var(--rarity-uncommon)',
          rare: 'var(--rarity-rare)',
          epic: 'var(--rarity-epic)',
          legendary: 'var(--rarity-legendary)',
        },
      },
      // Showroom type scale (UX overhaul plan 02): nothing below 14 px, so
      // text-xs is lifted to the same floor as text-sm. Sizes above 4xl stay
      // Tailwind's own.
      fontSize: {
        xs: ['14px', { lineHeight: '20px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['19px', { lineHeight: '28px' }],
        xl: ['24px', { lineHeight: '32px' }],
        '2xl': ['32px', { lineHeight: '38px' }],
        '3xl': ['46px', { lineHeight: '52px' }],
        '4xl': ['64px', { lineHeight: '68px' }],
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace'],
        display: ['var(--font-display)', 'sans-serif'],
        body: ['var(--font-body)', 'sans-serif'],
      },
      keyframes: {
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(16px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'stagger-fade-up': {
          '0%': { opacity: '0', transform: 'translateY(16px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        // Sheet slides (UX overhaul plan 08): bottom edge on phones, right edge from md.
        'sheet-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'sheet-down': {
          '0%': { transform: 'translateY(0)' },
          '100%': { transform: 'translateY(100%)' },
        },
        'sheet-in': {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'sheet-out': {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'glow-pulse': {
          '0%, 100%': { boxShadow: '0 0 8px rgba(34, 211, 238, 0.3)' },
          '50%': { boxShadow: '0 0 20px rgba(34, 211, 238, 0.5)' },
        },
      },
      animation: {
        'fade-in-up': 'fade-in-up 0.3s ease-out',
        'fade-in': 'fade-in 0.2s ease-out',
        shimmer: 'shimmer 1.5s infinite linear',
        'slide-in-right': 'slide-in-right 0.3s ease-out',
        'slide-up': 'slide-up 0.3s ease-out',
        'stagger-fade-up': 'stagger-fade-up 0.4s ease-out both',
        'glow-pulse': 'glow-pulse 2s ease-in-out infinite',
        'sheet-up': 'sheet-up 0.2s ease-out',
        'sheet-down': 'sheet-down 0.15s ease-in',
        'sheet-in': 'sheet-in 0.2s ease-out',
        'sheet-out': 'sheet-out 0.15s ease-in',
      },
    },
  },
  plugins: [typography],
}
