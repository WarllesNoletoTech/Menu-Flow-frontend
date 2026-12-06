import type { Config } from 'tailwindcss';

const token = (key: string) => `rgb(var(--mf-${key}-rgb) / <alpha-value>)`;

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: token('primary'),
        lime: token('accent'),
        primary: token('primary'),
        'primary-hover': token('primary-hover'),
        accent: token('accent'),
        gold: token('gold'),
        sidebar: token('sidebar'),
        'sidebar-hover': token('sidebar-hover'),
        background: token('background'),
        surface: token('surface'),
        'text-primary': token('text-primary'),
        'text-secondary': token('text-secondary'),
        border: token('border'),
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
        info: token('info'),
      },
      fontFamily: {
        sans: ['var(--mf-font-body)'],
        heading: ['var(--mf-font-heading)'],
      },
      boxShadow: { soft: 'var(--mf-shadow)' },
    },
  },
  plugins: [],
} satisfies Config;
