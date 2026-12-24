/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './App.{js,jsx,ts,tsx}',
    './app/**/*.{js,jsx,ts,tsx}',
    './components/**/*.{js,jsx,ts,tsx}',
  ],

  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        paper: '#ffffff',
        plum: 'rgb(var(--color-accent) / <alpha-value>)',
        hero: 'rgb(var(--color-hero) / <alpha-value>)',
        'plum-deep': 'rgb(var(--color-accent-deep) / <alpha-value>)',
        'plum-light': 'rgb(var(--color-accent-text) / <alpha-value>)',
        'on-accent': 'rgb(var(--color-on-accent) / <alpha-value>)',
        copy: 'rgb(var(--color-copy) / <alpha-value>)',
        muted: '#616161',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        'surface-raised': 'rgb(var(--color-raised) / <alpha-value>)',
        lavender: '#d8c9ff',
      },
      borderRadius: { xl: '10px', '2xl': '14px', '3xl': '20px' },
    },
  },
  plugins: [],
};
