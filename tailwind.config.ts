import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lav: {
          50: '#F5F3FF',
          100: '#ECE9FD',
          200: '#DAD4FB',
          300: '#BDB3F5',
          400: '#9C8FEC',
          500: '#7E6FE0',
          600: '#6656CF',
          700: '#5244B0',
          800: '#3E348A',
          900: '#2B2563',
          950: '#1A1640',
        },
        night: { 900: '#100E24', 800: '#17142F', 700: '#201C3F', 600: '#2B2652' },
      },
      fontFamily: {
        display: ['Lora', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'Arial', 'sans-serif'],
      },
      boxShadow: { soft: '0 8px 30px -12px rgba(82, 68, 176, 0.25)' },
    },
  },
  plugins: [],
};
export default config;
