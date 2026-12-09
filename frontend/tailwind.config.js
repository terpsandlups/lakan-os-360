/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        surface: {
          950: '#0B0E14',
          900: '#111621',
          850: '#161C2A',
          800: '#1D2536',
        },
      },
      boxShadow: {
        'card-dark': '0 1px 2px 0 rgba(0, 0, 0, 0.28)',
        'card-light': '0 1px 2px 0 rgba(15, 23, 42, 0.05)',
      },
    },
  },
  plugins: [],
};
