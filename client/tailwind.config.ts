import type { Config } from 'tailwindcss'
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        inter: ['Inter', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#0F766E',
          hover: '#115E59',
          light: '#CCFBF1',
          muted: '#F0FDFA',
        },
        surface: {
          DEFAULT: '#FAF8F5',
          card: '#FFFFFF',
          secondary: '#F5F3EF',
        },
        border: {
          DEFAULT: '#E8E4DD',
          strong: '#D1CBC0',
        },
        content: {
          primary: '#1C1C1C',
          secondary: '#6B6B6B',
          muted: '#9CA3AF',
        },
      },
      animation: {
        marquee: 'marquee 30s linear infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0,0,0,0.06), 0 1px 2px -1px rgba(0,0,0,0.04)',
        elevated: '0 4px 12px 0 rgba(0,0,0,0.08), 0 2px 4px -2px rgba(0,0,0,0.04)',
        modal: '0 20px 60px 0 rgba(0,0,0,0.12)',
      },
      borderRadius: {
        DEFAULT: '8px',
        lg: '12px',
        xl: '16px',
      },
    },
  },
  plugins: [],
}
export default config
