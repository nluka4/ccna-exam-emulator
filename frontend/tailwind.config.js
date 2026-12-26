/** Colours are CSS variables, so one class works in the light and the dark theme (see src/index.css). */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (name, steps) => Object.fromEntries(steps.map((step) => [step, token(`${name}-${step}`)]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        /** Strongest text colour. */
        fg: token('fg'),
        /** Text on a brand-500 fill. */
        onbrand: token('onbrand'),
        console: '#05080e',
        ink: scale('ink', [950, 900, 850, 800, 700, 600, 500]),
        slate: scale('slate', [100, 200, 300, 400, 500, 600]),
        /** Accent: actions, links and the current selection. */
        brand: scale('brand', [100, 200, 300, 400, 500, 600, 700, 800, 950]),
        /** Correct answers and passed exams. */
        ok: scale('ok', [200, 300, 400, 500, 800, 950]),
        amber: scale('amber', [100, 200, 300, 400, 500, 600, 700, 950]),
        red: scale('red', [100, 200, 300, 400, 500, 600, 800, 900, 950]),
      },
      fontFamily: {
        sans: ['"Host Grotesk Variable"', 'ui-sans-serif', 'system-ui', '"Segoe UI"', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      letterSpacing: { display: '-0.035em' },
      borderRadius: { DEFAULT: '3px', md: '4px', lg: '4px', xl: '6px', '2xl': '8px', '3xl': '8px' },
      boxShadow: { panel: 'var(--shadow-panel)' },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(.2,.8,.2,1)' },
      transitionDuration: { DEFAULT: '180ms' },
    },
  },
  plugins: [],
};
