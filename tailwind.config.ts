import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        page: 'var(--color-page)',
        surface: 'var(--color-surface)',
        'surface-placeholder': 'var(--color-surface-placeholder)',
        border: 'var(--color-border)',
        text: 'var(--color-text)',
        'text-muted': 'var(--color-text-muted)',
        primary: 'var(--color-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        'on-primary': 'var(--color-on-primary)',
        olive: 'var(--color-olive)',
        'on-olive': 'var(--color-on-olive)',
        gold: 'var(--color-gold)',
        'on-gold': 'var(--color-on-gold)',
        dark: 'var(--color-dark)',
        'on-dark': 'var(--color-on-dark)',
        'on-dark-muted': 'var(--color-on-dark-muted)',
        'status-new-bg': 'var(--color-status-new-bg)',
        'status-new-text': 'var(--color-status-new-text)',
        'status-confirmed-bg': 'var(--color-status-confirmed-bg)',
        'status-confirmed-text': 'var(--color-status-confirmed-text)',
        'status-packed-bg': 'var(--color-status-packed-bg)',
        'status-packed-text': 'var(--color-status-packed-text)',
        'status-shipped-bg': 'var(--color-status-shipped-bg)',
        'status-shipped-text': 'var(--color-status-shipped-text)',
        'status-delivered-bg': 'var(--color-status-delivered-bg)',
        'status-delivered-text': 'var(--color-status-delivered-text)',
        'status-cancelled-bg': 'var(--color-status-cancelled-bg)',
        'status-cancelled-text': 'var(--color-status-cancelled-text)',
        'swatch-terracotta': 'var(--color-swatch-terracotta)',
        'swatch-olive': 'var(--color-swatch-olive)',
        'swatch-brown': 'var(--color-swatch-brown)',
        'swatch-beige': 'var(--color-swatch-beige)',
        'swatch-navy': 'var(--color-swatch-navy)',
        'swatch-cream': 'var(--color-swatch-cream)',
      },
      fontFamily: {
        headline: ['var(--font-tajawal)'],
        title: ['var(--font-tajawal)'],
        body: ['var(--font-tajawal)'],
        label: ['var(--font-tajawal)'],
      },
      borderRadius: {
        sm: '4px',
        DEFAULT: '8px',
        md: '8px',
        lg: '8px',
      },
      transitionDuration: {
        ui: '150ms',
      },
    },
  },
  plugins: [],
};

export default config;
