/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        // ODG Brand Orange anchored at #FF7518
        brand: {
          50: '#fff6ed',
          100: '#ffebd4',
          200: '#ffd3a8',
          300: '#ffb370',
          400: '#ff9038',
          500: '#ff7518',
          600: '#d95800',
          700: '#b34600',
          800: '#8f3906',
          900: '#732f0a',
          950: '#3f1603',
        },
        // Warm neutral charcoal scale anchored to the logo outer ring (#3d3a39)
        slate: {
          50: '#faf9f7',
          100: '#f3f1ee',
          200: '#e5e2de',
          300: '#d0cbc6',
          400: '#9c9692',
          500: '#6f6965',
          600: '#55504d',
          700: '#45413f',
          800: '#3a3736',
          900: '#242221',
          950: '#161514',
        },
        charcoal: {
          700: '#494543',
          800: '#3d3a39',
          900: '#272524',
          950: '#161514',
        },
      },
    },
  },
  plugins: [],
};
