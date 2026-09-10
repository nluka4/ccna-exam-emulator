/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#effdf6', 100: '#d9fbe8', 200: '#b5f5d3', 300: '#7eeab6', 400: '#46d596',
          500: '#20b678', 600: '#159460', 700: '#14754e', 800: '#155d41', 900: '#144d37', 950: '#072b1f',
        },
        ink: { 950: '#070b12', 900: '#0b111d', 850: '#101827', 800: '#141e30', 700: '#1b2940', 600: '#263754', 500: '#385073' },
      },
      boxShadow: { panel: '0 24px 60px rgba(0,0,0,0.28)' },
    },
  },
  plugins: [],
};
