// Local-date helpers for the Week screen. Everything works on local midnight
// Date objects and "YYYY-MM-DD" strings parsed as LOCAL dates — parsing an ISO
// date with `new Date("2026-06-08")` treats it as UTC and shifts the weekday in
// negative-UTC zones.

export const DAY_KEYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const JS_TO_KEY = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export const startOfDay = (d) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const mondayOf = (d) => {
  const x = startOfDay(d);
  return addDays(x, -((x.getDay() + 6) % 7));
};

export const isoDate = (d) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const parseIsoDate = (iso) => {
  if (!iso || typeof iso !== "string") return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

export const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const dayKeyOf = (d) => JS_TO_KEY[d.getDay()];

export const weekDays = (monday) => DAY_KEYS.map((_, i) => addDays(monday, i));

// Monday-first 6×7 (or 5×7) grid covering the month of `d`.
export const monthGridDays = (d) => {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const start = mondayOf(first);
  const end = addDays(mondayOf(last), 6);
  const out = [];
  for (let x = start; x <= end; x = addDays(x, 1)) out.push(x);
  return out;
};

export const toMinutes = (hhmm) => {
  if (!hhmm || typeof hhmm !== "string") return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
};

// 24-hour clock, the design's "09:00".
export const hhmm = (mins) => {
  if (mins == null) return "";
  const h = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

// "1 h 30 min", "45 min", "2 h".
export const duration = (mins) => {
  if (mins == null || mins < 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${m} min`;
};

const fmt = (d, opts) => d.toLocaleDateString(undefined, opts);
export const weekdayLong = (d) => fmt(d, { weekday: "long" });
export const weekdayShort = (d) => fmt(d, { weekday: "short" });
export const monthLong = (d) => fmt(d, { month: "long" });
export const monthShort = (d) => fmt(d, { month: "short" });
export const monthYear = (d) => fmt(d, { month: "long", year: "numeric" });
export const monthYearShort = (d) => fmt(d, { month: "short", year: "numeric" });

// "23–29 November", or "30 November – 6 December" across a month boundary.
export const weekRangeLabel = (monday) => {
  const sun = addDays(monday, 6);
  if (monday.getMonth() === sun.getMonth()) return `${monday.getDate()}–${sun.getDate()} ${monthLong(sun)}`;
  return `${monday.getDate()} ${monthLong(monday)} – ${sun.getDate()} ${monthLong(sun)}`;
};

// Days from today to `d` (both at local midnight). 0 = today.
export const daysFrom = (today, d) => Math.round((startOfDay(d) - startOfDay(today)) / 86400000);

// "today", "tomorrow", "in 3 days", "2 days ago".
export const relativeDays = (n) => {
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
};

// Season label used for term names, matching how most Canadian universities
// name terms: Winter (Jan–Apr), Spring (May–Aug), Fall (Sep–Dec).
export const termSeason = (d) => {
  const m = d.getMonth();
  if (m <= 3) return "Winter";
  if (m <= 7) return "Spring";
  return "Fall";
};
