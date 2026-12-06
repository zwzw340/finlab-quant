/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0b1f33', 2: '#1e3a56' },
        navy: { DEFAULT: '#0b1f33', 2: '#123a5e' },
        teal: { DEFAULT: '#0f766e', 2: '#14b8a6', 3: '#5eead4' },
        gold: '#b8860b',
        paper: '#f5f7fb',
        line: { DEFAULT: '#e2e8f0', 2: '#edf1f6' },
        muted: { DEFAULT: '#5b6b7f', 2: '#7b8a9c' },
        up: '#e5484d',
        down: '#12a594',
      },
      fontFamily: {
        sans: [
          'PingFang SC',
          'Hiragino Sans GB',
          'Microsoft YaHei',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: ['JetBrains Mono', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 8px 30px rgba(15,35,58,.08)',
        'card-hover': '0 18px 50px rgba(15,35,58,.16)',
      },
      borderRadius: {
        xl2: '16px',
      },
    },
  },
  plugins: [],
};
