/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: '#CCFF00',
        'brand-hover': '#AACC00',
        trust: '#0055FF',
        danger: '#FF3333',
        surface: '#121212',
        'bg-primary': '#000000',
        'bg-secondary': '#0A0A0A',
      },
      fontFamily: {
        heading: ['Outfit', 'sans-serif'],
        body: ['Manrope', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
