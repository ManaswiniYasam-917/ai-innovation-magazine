/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        academic: ['Merriweather', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['"Plus Jakarta Sans"', 'Inter', 'sans-serif'],
      },
      colors: {
        college: {
          red: '#dc1414',
          orange: '#f26500',
          link: '#1155cc',
        },
        paper: {
          50: '#ffffff',
          100: '#fcfdff',
          200: '#f5f8fc',
          edge: '#e3e8f2',
        },
        mist: {
          blue: '#eaf2ff',
          lavender: '#f1edff',
          sage: '#eaf6f1',
        },
      },
      boxShadow: {
        book: '0 26px 65px -18px rgba(30, 52, 96, 0.24), 0 8px 20px -8px rgba(30, 52, 96, 0.14)',
        page: '0 4px 20px -4px rgba(30, 52, 96, 0.12)',
        card: '0 6px 18px -6px rgba(30, 52, 96, 0.10)',
      },
    },
  },
  plugins: [],
};
