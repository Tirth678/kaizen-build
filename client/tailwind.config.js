/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#06111B',
        surface: '#0E1D2B',
        primary: '#22C7EE',
        accent: '#FF8A78',
        foreground: '#E7F7FB',
      },
    },
  },
  plugins: [],
};
