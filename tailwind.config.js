/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        bg: 'var(--color-bg)',
        surface1: 'var(--color-surface-1)',
        surface2: 'var(--color-surface-2)',
        surface3: 'var(--color-surface-3)',
        border: 'var(--color-border)',
        borderStrong: 'var(--color-border-strong)',
        textPrimary: 'var(--color-text-primary)',
        textSecondary: 'var(--color-text-secondary)',
        textMuted: 'var(--color-text-muted)',
        accent: 'var(--color-accent)',
        accentHover: 'var(--color-accent-hover)',
        accentSoft: 'var(--color-accent-soft)',
        accentText: 'var(--color-accent-text)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
        info: 'var(--color-info)',
        gold: 'var(--color-gold)',
      },
    },
  },
  plugins: [],
};
