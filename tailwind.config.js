/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Pro NLE dark surfaces (base #0f1115) + a single accent colour.
        ink: {
          950: '#0b0c0f',
          900: '#0f1115',
          850: '#13161b',
          800: '#171a20',
          750: '#1c2027',
          700: '#22262e',
          600: '#2b303a',
          500: '#3a404c',
          400: '#5a6170',
          300: '#8a91a0',
          200: '#b7bdc9',
          100: '#e4e7ee',
        },
        accent: {
          DEFAULT: '#7c5cff',
          hover: '#8f73ff',
          soft: 'rgba(124,92,255,0.14)',
          line: 'rgba(124,92,255,0.45)',
        },
      },
      fontSize: { '2xs': ['10px', '14px'] },
    },
  },
  plugins: [],
};
