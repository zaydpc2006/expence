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
        ink: '#000000',
        paper: '#ffffff',
        plum: '#8e60fe',
        'plum-deep': '#8057e4',
        'plum-light': '#9870fd',
        copy: '#fbfdfa',
        muted: '#616161',
        surface: '#191919',
        'surface-raised': '#25212f',
        lavender: '#d8c9ff',
      },
    },
  },
  plugins: [],
};
