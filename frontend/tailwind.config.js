/** @type {import('tailwindcss').Config} */
// Overprint brand tokens — mirrored in src/components/shared/brand.jsx (T, FF)
// and src/index.css (CSS variables). See DESIGN.md.
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Jost"', '"Futura"', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'sans-serif'],
        display: ['"Fraunces"', 'Georgia', 'serif'],
        serif: ['"Fraunces"', 'Georgia', 'serif'],
        mono: ['"DM Mono"', 'ui-monospace', '"SF Mono"', 'Menlo', 'monospace'],
      },
      colors: {
        // Hero: you, your timetable, primary buttons, focus.
        cobalt: {
          DEFAULT: '#1E48B8',
          dark: '#17388F',
          light: '#E3E9FA',
          line: '#CBD5F4',
        },
        // Friends' timetables and free slots.
        friend: '#FF7A5C',
        // Shared: shared classes, free together, RSVPs, invites (with the lens).
        marigold: {
          DEFAULT: '#FFB627',
          light: '#FFEBC2',
          dark: '#6B4A10',
        },
        exam: {
          DEFAULT: '#B4232F',
          light: '#F7D9DC',
          dark: '#8E1B26',
        },
        due: {
          DEFAULT: '#0F6A66',
          light: '#D3ECE9',
        },
        ink: {
          DEFAULT: '#17161A',
          60: '#5D5850', // design "Muted" — solid so small text keeps 4.5:1 on cream
          40: 'rgba(23, 22, 26, 0.4)',
          15: '#DDD5C5', // design "Line"
          8: 'rgba(23, 22, 26, 0.06)',
        },
        cream: '#FFFBF3',  // app ground
        paper: '#FBF9F4',  // design "Surface": cards and panels
        sand: '#F4EFE4',   // design "Paper": sign-in ground, reversed text
        chip: '#E9E3D7',   // neutral tag fill

        // Course colours: light, ink text, assigned in order (brand.jsx COURSE_COLORS).
        course: {
          cornflower: '#9AA8FF',
          coral: '#FF9F86',
          marigold: '#FFCB57',
          mint: '#86D9BD',
          lilac: '#C6B4FF',
          sky: '#93CEF2',
          pistachio: '#C8E085',
          pink: '#FFA6CC',
        },
        // Event colours: solid, white text (brand.jsx EVENT_COLORS).
        event: {
          cobalt: '#1E48B8',
          plum: '#7B3AA6',
          berry: '#B03A8C',
          moss: '#4A7A1C',
          brass: '#8A5A10',
          graphite: '#45434C',
        },

        // Transitional aliases: the old names now resolve to the new roles so
        // unmigrated screens pick up the rebrand. Removed once every screen
        // uses the names above.
        coral: {
          DEFAULT: '#1E48B8',
          dark: '#17388F',
          light: '#E3E9FA',
        },
        lilac: {
          DEFAULT: '#C6B4FF',
          dark: '#7B3AA6',
        },
        lime: {
          DEFAULT: '#FFB627',
        },
        brand: {
          DEFAULT: '#1E48B8',
          dark: '#17388F',
          light: '#E3E9FA',
        },
        'brand-secondary': '#C6B4FF',
        'brand-accent': '#FFB627',
      },
      boxShadow: {
        float: '0 6px 20px rgba(23, 22, 26, 0.10)',
        fab: '0 10px 24px rgba(30, 72, 184, 0.35)',
      },
      keyframes: {
        'snap-pulse': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(30, 72, 184, 0.6)' },
          '50%': { boxShadow: '0 0 0 6px rgba(30, 72, 184, 0)' },
        },
      },
      animation: {
        'snap-pulse': 'snap-pulse 2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
