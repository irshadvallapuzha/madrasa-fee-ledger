/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        institutional: {
          emerald: '#064e3b',
          'emerald-light': '#065f46',
          teal: '#0f766e',
          'teal-light': '#14b8a6',
          gold: '#f59e0b',
          'gold-dark': '#b45309',
          'gold-light': '#fef3c7',
        }
      },
      fontFamily: {
        malayalam: ['"Adobe Caslon Pro"', '"Caslon"', '"Noto Sans Malayalam"', '"Manjari"', '"Gayathri"', 'serif', 'sans-serif'],
        caslon: ['"Adobe Caslon Pro"', '"Caslon"', 'Georgia', 'serif'],
      }
    },
  },
  plugins: [],
}
