export default {
  content: ['./index.html', './src/**/*.{jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      // tokens the vendored Kavyn UI components expect (they target Tailwind v4 theme vars)
      colors: { bg: 'var(--bg)', tx: 'var(--tx)', acc: 'var(--acc)', 'acc-fg': 'var(--acc-fg)' },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-12px)' } },
        rise: { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: { float: 'float 6s ease-in-out infinite', rise: 'rise .35s ease-out both' },
    },
  },
  plugins: [],
}
