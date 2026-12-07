/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        nexus: {
          navy: '#142C49',
          'navy-dark': '#0E1F35',
          'navy-light': '#1E3F66',
          teal: '#087F75',
          'teal-dark': '#06665E',
          'teal-light': '#0B9E92',
          mint: '#EAF4F2',
          grey: '#F4F6F9',
          amber: '#D97736',
          'amber-bg': '#FEF3EB',
          red: '#D84F54',
          'red-bg': '#FDECEC',
          border: '#E2E8F0',
          slate: '#475569',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(20, 44, 73, 0.06), 0 1px 2px -1px rgba(20, 44, 73, 0.04)',
        elevated: '0 4px 12px -2px rgba(20, 44, 73, 0.08), 0 2px 4px -2px rgba(20, 44, 73, 0.04)',
      },
    },
  },
  plugins: [],
};
