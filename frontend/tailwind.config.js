/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#f4f1eb',
        ink: '#1c1b19',
        mute: '#746f68',
        line: '#ddd6cb',
      },
      fontFamily: {
        sans: ['"Instrument Sans"', 'Segoe UI', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
};
