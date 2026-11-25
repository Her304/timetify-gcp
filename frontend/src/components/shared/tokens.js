// Overprint brand tokens ("DESIGN.md"). Plain JS (no JSX) so constants and
// helpers can be shared without tripping react-refresh/only-export-components
// in brand.jsx. Mirrored in tailwind.config.js and src/index.css.

export const T = {
  // Roles
  cobalt:    '#1E48B8', // you, primary actions, focus — the brand colour
  cobaltDk:  '#17388F',
  cobaltLt:  '#E3E9FA',
  cobaltLine:'#CBD5F4',
  friend:    '#FF7A5C', // friends' timetables, free slots
  marigold:  '#FFB627', // shared: shared classes, free together, RSVPs, invites
  marigoldLt:'#FFEBC2',
  marigoldDk:'#6B4A10',
  exam:      '#B4232F',
  examLt:    '#F7D9DC',
  examDk:    '#8E1B26',
  due:       '#0F6A66',
  dueLt:     '#D3ECE9',

  // Neutrals
  ink:     '#17161A',
  ink60:   '#5D5850', // design "Muted"; solid so small text passes 4.5:1
  ink40:   'rgba(23, 22, 26, 0.4)',
  ink15:   '#DDD5C5', // design "Line"
  ink08:   'rgba(23, 22, 26, 0.06)',
  cream:   '#FFFBF3', // app ground
  paper:   '#FBF9F4', // design "Surface": cards, panels
  sand:    '#F4EFE4', // design "Paper": sign-in ground, text on cobalt
  chip:    '#E9E3D7', // neutral tag fill
  white:   '#FFFFFF',

  // Transitional aliases — old names resolve to the new roles so unmigrated
  // screens pick up the rebrand. Removed once every call site is migrated.
  coral:   '#1E48B8',
  coralDk: '#17388F',
  coralLt: '#E3E9FA',
  lilac:   '#C6B4FF',
  lilacDk: '#7B3AA6',
  lime:    '#FFB627',
  ink8:    'rgba(23, 22, 26, 0.06)',
};

export const FF = {
  display: '"Fraunces", Georgia, serif',
  sans:    '"Jost", "Futura", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
  mono:    '"DM Mono", ui-monospace, "SF Mono", Menlo, monospace',
  // Transitional alias: headings that used FF.serif now get Fraunces.
  serif:   '"Fraunces", Georgia, serif',
};

// Display type: Fraunces SemiBold with the soft axis at 100. Spread into a
// style object: <h1 style={{ ...DISPLAY, fontSize: 36 }}>. Tailwind: .t-display
export const DISPLAY = {
  fontFamily: FF.display,
  fontWeight: 600,
  letterSpacing: '-0.02em',
  fontVariationSettings: "'SOFT' 100",
};

// Course colours: light fills with ink text, assigned in order of the user's
// courses so a course keeps its colour everywhere it appears.
export const COURSE_COLORS = [
  { key: 'cornflower', bg: '#9AA8FF' },
  { key: 'coral',      bg: '#FF9F86' },
  { key: 'marigold',   bg: '#FFCB57' },
  { key: 'mint',       bg: '#86D9BD' },
  { key: 'lilac',      bg: '#C6B4FF' },
  { key: 'sky',        bg: '#93CEF2' },
  { key: 'pistachio',  bg: '#C8E085' },
  { key: 'pink',       bg: '#FFA6CC' },
];

export function courseColor(index) {
  const i = Number.isInteger(index) && index >= 0 ? index : 0;
  return COURSE_COLORS[i % COURSE_COLORS.length].bg;
}

// Event colours: solid fills with white text, so events never look like
// courses. Cobalt is the default (study sessions). Exam red, due teal and
// shared marigold are reserved and never offered here.
export const EVENT_COLORS = [
  { key: 'cobalt',   bg: '#1E48B8', label: 'Cobalt',   hint: 'Study sessions' },
  { key: 'plum',     bg: '#7B3AA6', label: 'Plum',     hint: 'Clubs and societies' },
  { key: 'berry',    bg: '#B03A8C', label: 'Berry',    hint: 'Social and birthdays' },
  { key: 'moss',     bg: '#4A7A1C', label: 'Moss',     hint: 'Sport and fitness' },
  { key: 'brass',    bg: '#8A5A10', label: 'Brass',    hint: 'Work and shifts' },
  { key: 'graphite', bg: '#45434C', label: 'Graphite', hint: 'Personal and appointments' },
];

export function eventColor(key) {
  return (EVENT_COLORS.find((c) => c.key === key) || EVENT_COLORS[0]).bg;
}
