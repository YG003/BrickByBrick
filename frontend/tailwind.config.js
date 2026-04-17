/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background:           '#e8f2ee',
        'surface-low':        '#ffffff',
        'surface-lowest':     '#f2f9f6',
        'surface-high':       '#c5d9d4',
        'on-surface':         '#0c1e1c',
        'on-surface-muted':   '#4a6861',
        primary:              '#158f81',
        'primary-container':  '#0d6b60',
        secondary:            '#2e8b60',
        tertiary:             '#3a7c7a',
      },
      fontFamily: {
        serif: ['Epilogue', 'system-ui', 'sans-serif'],
        sans:  ['Barlow', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '0.25rem',
        sm:      '0.125rem',
        md:      '0.25rem',
        lg:      '0.375rem',
        xl:      '0.5rem',
        full:    '9999px',
      },
      letterSpacing: {
        label: '0.12em',
      },
    },
  },
  plugins: [],
}
