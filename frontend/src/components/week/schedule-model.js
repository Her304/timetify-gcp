// Pure functions that turn the app's raw schedule data into dated items for
// the Day, Week and Month views. No React here, so it stays easy to test.
//
// Inputs:
//   classes   — App's `allClasses`: one row per weekday a class meets, for me
//               and my friends. `owner` is "Me", a friend's username, or
//               "<friend> & Me" for a class we share.
//   courses   — my courses from /api/courses/ (term dates, exams, assignments).
//   events    — /api/events/?week= rows (one per occurrence, `occurrence_date`).
//   skips     — { course_skips, event_skips } for the loaded weeks.
//   colors    — courseColorMap(courses).
//   showFriend — (username) => bool: whose schedules to lay over mine (the
//               "Showing" filter, friend-filter.js). My own classes and
//               events, and events I'm invited to, show whatever it says.
//
// Item kinds: class | event | exam | deadline. Every item has `start`/`end`
// in minutes since midnight (deadlines: `start` only), a `color`, and a `key`.

import { T, eventColor } from "@/components/shared/tokens";
import { baseCode } from "@/utils/course-colors";
import { wallClock } from "@/utils/item-dates";
import {
  DAY_KEYS, addDays, dayKeyOf, duration, hhmm, isoDate, mondayOf, parseIsoDate,
  startOfDay, termSeason, toMinutes, weekdayShort,
} from "./dates";

// Exams have a start time but no length; 90 minutes is the common midterm slot.
const EXAM_MINUTES = 90;

const splitOwners = (owner) =>
  String(owner || "")
    .split(/[,&]\s*/)
    .map((o) => o.trim())
    .filter(Boolean);

const normDay = (raw) => {
  const v = String(raw || "").toUpperCase().slice(0, 3);
  return DAY_KEYS.includes(v) ? v : null;
};

const showEveryone = () => true;

export function buildIndex({ classes = [], courses = [], events = [], skips = {}, colors = {}, showFriend = showEveryone }) {
  const courseById = new Map(courses.map((c) => [c.id, c]));
  const courseSkip = new Set((skips.course_skips || []).map((s) => `${s.course}|${s.date}`));
  const eventSkip = new Set((skips.event_skips || []).map((s) => `${s.event}|${s.date}`));

  // Weekday → merged class rows. Rows for the same class (same course, start
  // and room) from me and friends merge into one with every owner listed.
  const byDay = Object.fromEntries(DAY_KEYS.map((k) => [k, []]));
  const seen = new Map();
  classes.forEach((c) => {
    const day = normDay(c.day);
    if (!day) return;
    const key = `${day}|${c.course}|${c.start_time}|${c.classroom}`;
    // Hidden friends drop off the row; a row with nobody left goes.
    const owners = splitOwners(c.owner).filter((o) => o === "Me" || showFriend(o));
    if (!owners.length) return;
    if (seen.has(key)) {
      const row = seen.get(key);
      row.owners = Array.from(new Set([...row.owners, ...owners]));
      if (owners.includes("Me") && row.myCourseId == null) row.myCourseId = c.id;
      return;
    }
    const code = c.base_course || c.course;
    const row = {
      day,
      title: c.course,
      code,
      name: c.course_name || "",
      location: c.classroom || c.location || "",
      start: toMinutes(c.start_time),
      end: toMinutes(c.end_time),
      owners,
      myCourseId: owners.includes("Me") ? c.id : null,
      isLab: !!c.is_lab,
      raw: c,
    };
    seen.set(key, row);
    byDay[day].push(row);
  });

  const eventsByDate = new Map();
  events.forEach((e) => {
    if (!e.is_mine && e.my_invite_status === "DECLINED") return;
    // A friend's own event (not one I'm invited to) follows the filter.
    if (!e.is_mine && !e.my_invite_status && !showFriend(e.creator_username)) return;
    if (eventSkip.has(`${e.id}|${e.occurrence_date}`)) return;
    const start = toMinutes(e.start_time);
    const end = toMinutes(e.end_time);
    if (start == null || end == null) return;
    const list = eventsByDate.get(e.occurrence_date) || [];
    // The same occurrence can arrive from two overlapping week fetches.
    if (list.some((x) => x.raw.id === e.id)) return;
    const accepted = (e.invites || []).filter((i) => i.status === "ACCEPTED").length;
    list.push({
      kind: "event",
      key: `e-${e.id}-${e.occurrence_date}`,
      title: e.is_redacted ? `${e.creator_username} is busy` : e.name,
      location: e.location || "",
      start,
      end,
      color: eventColor(e.color),
      invite: !e.is_mine && e.my_invite_status === "PENDING",
      redacted: !!e.is_redacted,
      going: e.is_redacted ? 0 : accepted + 1, // + the creator
      from: e.is_mine ? null : e.creator_username,
      raw: e,
    });
    eventsByDate.set(e.occurrence_date, list);
  });

  // Exams and deadlines by local date.
  const examsByDate = new Map();
  const dueByDate = new Map();
  courses.forEach((c) => {
    const code = baseCode(c);
    const color = colors[code];
    (c.exams || []).forEach((x) => {
      if (!x.exam_date) return;
      const { iso, mins } = wallClock(x.exam_date);
      if (!iso) return;
      const list = examsByDate.get(iso) || [];
      list.push({
        kind: "exam",
        key: `x-${x.id}`,
        title: x.exam_topic,
        code,
        courseColor: color,
        start: mins,
        end: mins == null ? null : mins + EXAM_MINUTES,
        estimate: !!x.date_is_estimate,
        done: !!x.is_completed,
        color: T.exam,
        raw: x,
        course: c,
      });
      examsByDate.set(iso, list);
    });
    (c.assignments || []).forEach((a) => {
      if (!a.assignment_due || a.is_completed) return;
      const { iso, mins } = wallClock(a.assignment_due);
      if (!iso) return;
      const list = dueByDate.get(iso) || [];
      list.push({
        kind: "deadline",
        key: `d-${a.id}`,
        title: a.assignment_topic,
        code,
        courseColor: color,
        start: mins,
        estimate: !!a.date_is_estimate,
        color: T.due,
        raw: a,
        course: c,
      });
      dueByDate.set(iso, list);
    });
  });

  return { byDay, courseById, courseSkip, eventsByDate, examsByDate, dueByDate, colors };
}

// Is a course in session on `date`? Unknown courses (friends') always are.
const inTerm = (course, date) => {
  if (!course) return true;
  const s = parseIsoDate(course.start_date);
  const e = parseIsoDate(course.end_date);
  if (s && date < s) return false;
  if (e && date > e) return false;
  return true;
};

// Classes meeting on `date`. Options:
//   friends — include classes only friends take (Week grid shows them).
export function classesOn(index, date, { friends = false } = {}) {
  const iso = isoDate(date);
  return index.byDay[dayKeyOf(date)]
    .filter((row) => {
      const mine = row.myCourseId != null;
      if (!mine && !friends) return false;
      if (mine && !inTerm(index.courseById.get(row.myCourseId), date)) return false;
      return true;
    })
    .map((row) => {
      const mine = row.myCourseId != null;
      const friendOwners = row.owners.filter((o) => o !== "Me");
      return {
        kind: "class",
        key: `c-${row.day}-${row.title}-${row.start}-${row.location}-${iso}`,
        title: row.title,
        code: row.code,
        name: row.name,
        location: row.location,
        start: row.start,
        end: row.end,
        mine,
        friends: friendOwners,
        shared: mine && friendOwners.length > 0,
        skipped: mine && index.courseSkip.has(`${row.myCourseId}|${iso}`),
        color: mine ? index.colors[row.code] || T.chip : T.friend,
        courseId: row.myCourseId,
        row,
      };
    })
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
}

export const eventsOn = (index, date) =>
  [...(index.eventsByDate.get(isoDate(date)) || [])].sort((a, b) => a.start - b.start);

export const examsOn = (index, date) => index.examsByDate.get(isoDate(date)) || [];
export const deadlinesOn = (index, date) => index.dueByDate.get(isoDate(date)) || [];

// Everything on one day, in time order (deadlines sort by due time).
export function itemsOn(index, date, opts) {
  return [
    ...classesOn(index, date, opts),
    ...eventsOn(index, date),
    ...examsOn(index, date),
    ...deadlinesOn(index, date),
  ].sort((a, b) => (a.start ?? -1) - (b.start ?? -1));
}

// The term covering `date`, from my courses' start/end dates:
// { label: "Fall 2026", week: 12 } — week counts Mondays from the earliest
// course start. Null outside every term.
export function termOn(courses, date) {
  const d = startOfDay(date);
  const covering = courses.filter((c) => {
    if (c.parent_course_id) return false;
    const s = parseIsoDate(c.start_date);
    const e = parseIsoDate(c.end_date);
    return s && e && s <= d && d <= e;
  });
  if (!covering.length) return null;
  const start = covering.map((c) => parseIsoDate(c.start_date)).sort((a, b) => a - b)[0];
  const week = Math.floor((mondayOf(d) - mondayOf(start)) / (7 * 86400000)) + 1;
  return { label: `${termSeason(start)} ${start.getFullYear()}`, week };
}

// My next class from `now`, looking up to two weeks ahead. Skipped classes
// don't count. Returns { item, date, minutesUntil } or null.
export function nextClass(index, now) {
  const nowMins = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 14; i += 1) {
    const date = addDays(startOfDay(now), i);
    const next = classesOn(index, date).find(
      (c) => !c.skipped && c.start != null && (i > 0 || c.start > nowMins)
    );
    if (next) {
      const at = new Date(date);
      at.setMinutes(next.start);
      return { item: next, date, minutesUntil: Math.round((at - now) / 60000) };
    }
  }
  return null;
}

// "in 1 h 40 min" for today; "tomorrow 09:00" / "Thu 09:00" further out.
export function untilLabel(next, now) {
  if (!next) return "";
  const dayDiff = Math.round((startOfDay(next.date) - startOfDay(now)) / 86400000);
  if (dayDiff === 0) return `in ${duration(next.minutesUntil)}`;
  if (dayDiff === 1) return `tomorrow ${hhmm(next.item.start)}`;
  return `${weekdayShort(next.date)} ${hhmm(next.item.start)}`;
}

// CourseDetailsModal still takes the old week-view entry shape.
export function toCourseModalEntry(item) {
  const c = item.row.raw;
  return {
    dayKey: item.row.day,
    course: c.course,
    baseCourse: c.base_course || c.course,
    courseId: c.course_id || c.base_course || c.course,
    location: item.location,
    start: item.start,
    end: item.end,
    startStr: c.start_time,
    endStr: c.end_time,
    courseName: item.name,
    owners: item.row.owners,
    rawId: c.id,
  };
}

// What the "This week" cards and the desktop side column show, looking seven
// days ahead from `now` (skips cover the current Monday–Sunday):
//   invites  — events I'm invited to and haven't answered
//   exams    — upcoming exams (not marked done)
//   due      — upcoming deadlines
//   skipped  — classes I chose to skip this week
export function thisWeek(index, now) {
  const today = startOfDay(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const upcoming = (item, date) => date > today || item.start == null || item.start >= nowMins;
  const out = { invites: [], exams: [], due: [], skipped: [] };
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(today, i);
    eventsOn(index, date).forEach((e) => { if (e.invite && upcoming(e, date)) out.invites.push({ ...e, date }); });
    examsOn(index, date).forEach((x) => { if (!x.done && upcoming(x, date)) out.exams.push({ ...x, date }); });
    deadlinesOn(index, date).forEach((d) => { if (upcoming(d, date)) out.due.push({ ...d, date }); });
  }
  const monday = mondayOf(today);
  for (let i = 0; i < 7; i += 1) {
    const date = addDays(monday, i);
    classesOn(index, date).forEach((c) => { if (c.skipped) out.skipped.push({ ...c, date }); });
  }
  return out;
}

// Markers for one day: classes by course colour, then events, exams,
// deadlines and invites. Capped so a busy day still fits under its date.
export function dayMarkers(index, date, { classes = true, max = 4 } = {}) {
  const out = [];
  if (classes) {
    const seen = new Set();
    classesOn(index, date).forEach((c) => {
      if (c.skipped || seen.has(c.code)) return;
      seen.add(c.code);
      out.push({ kind: "class", color: c.color, key: `c${c.code}` });
    });
  }
  eventsOn(index, date).forEach((e) => {
    if (e.redacted) return;
    out.push(e.invite ? { kind: "invite", key: e.key } : { kind: "event", color: e.color, key: e.key });
  });
  examsOn(index, date).forEach((x) => out.push({ kind: "exam", key: x.key }));
  deadlinesOn(index, date).forEach((d) => out.push({ kind: "deadline", key: d.key }));
  // Exams and invites matter most when space runs out.
  const rank = { exam: 0, invite: 1, deadline: 2, event: 3, class: 4 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind]).slice(0, max).sort((a, b) => rank[b.kind] - rank[a.kind]);
}


export const countLabel = (items) => {
  // Friends' classes (shown when the filter includes them) aren't counted as mine.
  const n = (kind) => items.filter((i) => i.kind === kind && !i.skipped && !(kind === "class" && !i.mine)).length;
  const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;
  const parts = [];
  if (n("class")) parts.push(plural(n("class"), "class", "classes"));
  if (n("event")) parts.push(plural(n("event"), "event", "events"));
  if (n("exam")) parts.push(plural(n("exam"), "exam", "exams"));
  if (n("deadline")) parts.push(plural(n("deadline"), "deadline", "deadlines"));
  return parts.join(" · ") || "Nothing planned";
};

