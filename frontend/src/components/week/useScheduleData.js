import { useEffect, useMemo, useRef, useState } from "react";
import { authenticatedFetch } from "@/utils/api";
import { isoDate, mondayOf } from "./dates";

const API = import.meta.env.VITE_API_URL;

// Each cache entry remembers the App data it was fetched under; once App's
// data changes, older entries count as missing and are fetched again.
const isFresh = (entry, events, skips) => !!entry && entry.events0 === events && entry.skips0 === skips;

async function fetchWeek(mondayIso) {
  const [ev, sk] = await Promise.all([
    authenticatedFetch(`${API}/api/events/?week=${mondayIso}`),
    authenticatedFetch(`${API}/api/schedule-skips/?week=${mondayIso}`),
  ]);
  return {
    events: ev.ok ? await ev.json() : [],
    skips: sk.ok ? await sk.json() : { course_skips: [], event_skips: [] },
  };
}

// Events and skips for every week in `mondays` (ISO Monday strings).
//
// The current week comes from App (`events`, `scheduleSkips`), which already
// refreshes it after any RSVP or edit anywhere in the app. Other weeks are
// fetched here on demand and cached; the cache is dropped whenever App's data
// changes, since an edit to a repeating event touches every week.
const NO_EVENTS = [];
const NO_SKIPS = { course_skips: [], event_skips: [] };

export function useScheduleData(mondays, { events: eventsIn, scheduleSkips: skipsIn }) {
  // Stable fallbacks: a fresh [] each render would look like new data and
  // refetch every week forever.
  const events = eventsIn || NO_EVENTS;
  const scheduleSkips = skipsIn || NO_SKIPS;
  const currentIso = isoDate(mondayOf(new Date()));
  const [cache, setCache] = useState({});
  const inflight = useRef(new Set());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const key = mondays.join(",");

  // Not cancelled on re-run: the effect re-runs every time one week lands in
  // the cache, and cancelling would drop the other weeks still in flight.
  useEffect(() => {
    key.split(",").filter(Boolean).forEach((m) => {
      if (m === currentIso || isFresh(cache[m], events, scheduleSkips) || inflight.current.has(m)) return;
      inflight.current.add(m);
      const stamp = { events0: events, skips0: scheduleSkips };
      fetchWeek(m)
        .then((data) => {
          // Clear the flag before the cache update re-runs this effect, so a
          // result that landed stale can be fetched again straight away.
          inflight.current.delete(m);
          if (mounted.current) setCache((prev) => ({ ...prev, [m]: { ...data, ...stamp } }));
        })
        .catch(() => inflight.current.delete(m));
    });
  }, [key, currentIso, cache, events, scheduleSkips]);

  return useMemo(() => {
    const allEvents = [];
    const courseSkips = [];
    const eventSkips = [];
    let loading = false;
    key.split(",").filter(Boolean).forEach((m) => {
      if (m === currentIso) {
        allEvents.push(...events);
        courseSkips.push(...(scheduleSkips.course_skips || []));
        eventSkips.push(...(scheduleSkips.event_skips || []));
        return;
      }
      const entry = cache[m];
      if (!isFresh(entry, events, scheduleSkips)) {
        loading = true;
        return;
      }
      allEvents.push(...entry.events);
      courseSkips.push(...(entry.skips.course_skips || []));
      eventSkips.push(...(entry.skips.event_skips || []));
    });
    return { events: allEvents, skips: { course_skips: courseSkips, event_skips: eventSkips }, loading };
  }, [key, currentIso, events, scheduleSkips, cache]);
}

// The last course list fetched this session, so moving between screens
// paints straight away while the fresh copy loads (cleared on reload).
let lastCourses = null;

// My courses with term dates, exams, assignments and weekly topics.
export function useMyCourses() {
  const [courses, setCourses] = useState(() => lastCourses || []);
  useEffect(() => {
    let cancelled = false;
    authenticatedFetch(`${API}/api/courses/`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        lastCourses = list;
        if (!cancelled) setCourses(list);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  return courses;
}
