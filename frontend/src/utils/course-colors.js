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
