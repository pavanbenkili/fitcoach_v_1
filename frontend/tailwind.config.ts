import type { Config } from 'tailwindcss';

// Every color is a CSS variable (see globals.css) so light and dark themes swap in one place.
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        soft: token('soft'),
        line: token('line'),
        ink: token('ink'),
        muted: token('muted'),
        primary: token('primary'),
        'primary-soft': token('primary-soft'),
        'on-primary': token('on-primary'),
        accent: token('accent'),
        'accent-soft': token('accent-soft'),
        success: token('success'),
        'success-soft': token('success-soft'),
        danger: token('danger'),
        'danger-soft': token('danger-soft'),
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-display)'],
      },
      keyframes: {
        rise: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        blink: {
          '0%, 80%, 100%': { opacity: '0.25' },
          '40%': { opacity: '1' },
        },
      },
      animation: {
        rise: 'rise 0.2s ease-out both',
        blink: 'blink 1.2s infinite ease-in-out',
      },
    },
  },
  plugins: [],
};

export default config;
