// Exam and assignment datetimes are stored date-only, as midnight UTC
// ("2026-11-27T00:00:00Z"): the syllabus parser, the course editor and the
// LMS sync all write them that way. Converting them to local time would move
// every one to the evening before in the Americas, so read the date (and any
// time) straight from the string as wall-clock values.

const two = (n) => String(n).padStart(2, "0");

// { iso: "YYYY-MM-DD" | null, date: local-midnight Date | null, mins: minutes
// since midnight | null }. Midnight means "no time".
export function wallClock(value) {
  if (!value || typeof value !== "string") return { iso: null, date: null, mins: null };
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return { iso: null, date: null, mins: null };
  const t = /T(\d{2}):(\d{2})/.exec(value);
  const mins = t ? Number(t[1]) * 60 + Number(t[2]) : 0;
  return { iso: `${y}-${two(m)}-${two(d)}`, date: new Date(y, m - 1, d), mins: mins === 0 ? null : mins };
}
