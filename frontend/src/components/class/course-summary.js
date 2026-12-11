// Plain helpers for the Classes list and class pages: schedule lines, the tag
// on a course card, "Coming up" items and the current week.

import { wallClock } from "@/utils/item-dates";
import { baseCode } from "@/utils/course-colors";

const DAY_ORDER = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const DAY_LABEL = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };
const normDay = (d) => String(d || "").toUpperCase().slice(0, 3);
const hm = (t) => String(t || "").slice(0, 5);

export const isTopLevel = (c) => !c.parent_course;

// My parent courses, oldest first (the order colours are assigned in).
export const topLevelCourses = (courses) =>
  courses.filter(isTopLevel).sort((a, b) => (a.id ?? 0) - (b.id ?? 0));

// The lab/tutorial sections of a course.
export const sectionsOf = (course, courses) => courses.filter((c) => c.parent_course === course.id);

// "Mon, Wed 09:00" from a course's own rep_date + start time.
function meetingLine(c, { withEnd = false, label = "" } = {}) {
  const days = String(c.rep_date || "")
    .split(",")
    .map(normDay)
    .filter((d) => DAY_ORDER.includes(d))
    .sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b));
  if (!days.length) return "";
  const time = withEnd ? `${hm(c.start_time)}–${hm(c.end_time)}` : hm(c.start_time);
  return `${days.map((d) => DAY_LABEL[d]).join(", ")}${label ? ` ${label}` : ""} ${time}`;
}

// "Mon, Wed 09:00 · Fri lab 13:00" — the course plus its sections.
export function scheduleLine(course, courses, { withEnd = false } = {}) {
  const parts = [meetingLine(course, { withEnd, label: course.is_lab ? "lab" : "" })];
  sectionsOf(course, courses).forEach((s) => parts.push(meetingLine(s, { label: s.is_lab ? "lab" : "section" })));
  return parts.filter(Boolean).join(" · ");
}

const shortWeekday = (d) => d.toLocaleDateString(undefined, { weekday: "short" });
const firstWord = (s) => String(s || "").trim().split(/\s+/)[0] || "";

// Exams and assignments of a course (and its sections) as dated items.
// kind: exam | deadline. date null = not announced (TBA).
export function courseItems(course, courses = []) {
  const all = [course, ...sectionsOf(course, courses)];
  const out = [];
  all.forEach((c) => {
    (c.exams || []).forEach((x) => {
      const w = wallClock(x.exam_date);
      out.push({
        kind: "exam", key: `x-${x.id}`, title: x.exam_topic, details: x.exam_details, date: w.date, mins: w.mins,
        estimate: !!x.date_is_estimate, done: !!x.is_completed, lmsUrl: x.lms_url, code: baseCode(course),
      });
    });
    (c.assignments || []).forEach((a) => {
      const w = wallClock(a.assignment_due);
      out.push({
        kind: "deadline", key: `d-${a.id}`, title: a.assignment_topic, details: a.assignment_detail, date: w.date, mins: w.mins,
        estimate: !!a.date_is_estimate, done: !!a.is_completed, lmsUrl: a.lms_url, code: baseCode(course),
      });
    });
  });
  return out;
}

// Upcoming (today onwards, not done) sorted by date; TBA items last.
export function upcoming(items, today) {
  const dated = items.filter((i) => i.date && i.date >= today && !i.done).sort((a, b) => a.date - b.date || (a.mins ?? 0) - (b.mins ?? 0));
  const tba = items.filter((i) => !i.date && !i.done);
  return [...dated, ...tba];
}

const daysBetween = (today, d) => Math.round((d - today) / 86400000);

// Tag shown on an item row: "Exam", or for deadlines "Today"/"Tomorrow"/"In 3 days".
export function itemTag(item, today) {
  if (!item.date) return null;
  if (item.kind === "exam") return { tone: "exam", text: item.estimate ? "Exam · est." : "Exam" };
  const n = daysBetween(today, item.date);
  const text = n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 14 ? `In ${n} days` : null;
  return text ? { tone: "due", text: item.estimate ? `${text} · est.` : text } : null;
}

// Tag pinned under a course card's tile: the next exam or deadline within a
// week, e.g. "Midterm Fri" or "A4 due Fri".
export function cardTag(items, today) {
  const next = upcoming(items, today).find((i) => i.date && daysBetween(today, i.date) <= 7);
  if (!next) return null;
  const word = firstWord(next.title);
  const short = word.length <= 8 ? word : "";
  const day = daysBetween(today, next.date) === 0 ? "today" : shortWeekday(next.date);
  if (next.kind === "exam") return { tone: "exam", text: short ? `${short} ${day}` : `Exam ${day}` };
  return { tone: "due", text: short ? `${short} due ${day}` : `Due ${day}` };
}

// Weeks sorted by date with the current one marked.
// { weeks, currentIndex, thisWeekIndex, total }
// - currentIndex: the latest week that has started (-1 before the first);
//   it measures progress, so it stays on the last week once the term ends.
// - thisWeekIndex: the week to label "This week". A topic holds the label
//   until the next topic's date, or for 7 days if it is the last one, so the
//   final topic doesn't stay "This week" for ever. -1 when none applies.
// total is the term length (the highest week number), since a syllabus
// often skips weeks (reading week, exam weeks) that never get a row.
export function weeksWithCurrent(course, today) {
  const weeks = [...(course.weeks || [])]
    .map((w) => ({ ...w, date: wallClock(w.week_date).date }))
    .filter((w) => w.date)
    .sort((a, b) => a.date - b.date);
  let currentIndex = -1;
  weeks.forEach((w, i) => { if (w.date <= today) currentIndex = i; });
  let thisWeekIndex = currentIndex;
  if (currentIndex >= 0 && currentIndex === weeks.length - 1) {
    const d = weeks[currentIndex].date;
    const weekEnds = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
    if (today >= weekEnds) thisWeekIndex = -1;
  }
  const total = Math.max(weeks.length, ...weeks.map((w) => Number(w.week_number) || 0));
  return { weeks, currentIndex, thisWeekIndex, total };
}

// Free-text search over code, name, room, topics, exams and deadlines.
export function matchesSearch(course, courses, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    course.course_id, course.course_name, course.classroom,
    ...(course.weeks || []).map((w) => w.week_topic),
    ...courseItems(course, courses).map((i) => i.title),
  ].join(" \n").toLowerCase();
  return hay.includes(q);
}
