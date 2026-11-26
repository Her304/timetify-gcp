import { COURSE_COLORS } from "@/components/shared/tokens";

// The code a course is grouped under: a lab/tutorial section shares its
// parent's code (and so its colour).
export const baseCode = (course) => course?.parent_course_id || course?.course_id || "";

// Course colours are assigned in the order the user added their courses
// (ascending id), one per base code, so a course keeps the same colour on
// every screen and adding a new course never recolours the old ones.
// Returns { [baseCode]: hex }.
export function courseColorMap(courses = []) {
  const out = {};
  let next = 0;
  [...courses]
    .filter((c) => c && c.course_id)
    .sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
    .forEach((c) => {
      const code = baseCode(c);
      if (!code || out[code]) return;
      out[code] = COURSE_COLORS[next % COURSE_COLORS.length].bg;
      next += 1;
    });
  return out;
}

// Mix a hex colour with white. amount = 0 → the colour, 1 → white. Used for
// the soft header wash behind "Next class".
export function tint(hex, amount) {
  const n = parseInt(String(hex).replace("#", ""), 16);
  if (Number.isNaN(n)) return hex;
  const mix = (c) => Math.round(c + (255 - c) * amount);
  const r = mix((n >> 16) & 255);
  const g = mix((n >> 8) & 255);
  const b = mix(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

// Colours to paint with while /api/courses/ is still loading, so classes
// don't flash a neutral colour on first load. Uses the map saved from the
// last full load (course codes → hex only, cleared on logout), else derives
// one from my schedule rows (which carry the same course ids). The real map
// replaces it as soon as courses arrive.
// Also removed by both logout paths (App.jsx, utils/api.js).
const COLOR_CACHE_KEY = "course_colors";

export function rememberCourseColors(map) {
  try {
    if (map && Object.keys(map).length) localStorage.setItem(COLOR_CACHE_KEY, JSON.stringify(map));
  } catch { /* storage full or blocked: the seed just falls back to rows */ }
}

export function seedCourseColors(scheduleRows = []) {
  try {
    const saved = JSON.parse(localStorage.getItem(COLOR_CACHE_KEY) || "null");
    if (saved && typeof saved === "object" && !Array.isArray(saved)) return saved;
  } catch { /* unreadable: derive instead */ }
  return courseColorMap(scheduleRows.filter((r) => r.owner === "Me"));
}
