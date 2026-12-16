/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#050814',
        midnight: '#080d1f',
        indigoDeep: '#0e1633',
        panel: '#101938',
        cyanPulse: '#00f0ff',
        violetShift: '#8b5cf6',
        magentaFlare: '#ec4899',
        emeraldSafe: '#10b981',
        amberWarn: '#f59e0b',
        coralAlert: '#ef4444',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        cyanGlow: '0 0 28px rgba(0, 240, 255, 0.22)',
        violetGlow: '0 0 28px rgba(139, 92, 246, 0.24)',
        magentaGlow: '0 0 24px rgba(236, 72, 153, 0.22)',
      },
    },
  },
  plugins: [],
}
