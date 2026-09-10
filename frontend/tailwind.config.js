/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eefcf3',
          100: '#d6f7e2',
          200: '#aeedc8',
          300: '#79dda8',
          400: '#43c583',
          500: '#22a968',
          600: '#158a54',
          700: '#136e46',
          800: '#13573a',
          900: '#114831',
          950: '#06281b',
        },
        ink: {
          900: '#0b1220',
          800: '#121a2b',
          700: '#1a2439',
          600: '#232f4a',
          500: '#31405f',
        },
      },
    },
  },
  plugins: [],
};
