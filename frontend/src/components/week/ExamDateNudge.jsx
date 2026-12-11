import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Marker } from "@/components/shared/brand";
import { baseCode } from "@/utils/course-colors";
import { wallClock } from "@/utils/item-dates";

// ─── Exam dates still TBA as the term winds down ──
// Final-exam schedules are posted late in term, so an exam that's still TBA
// (or only an accepted estimate) gets a nudge from about a month before its
// class ends — and, if snoozed, once more at two weeks. Snoozes are a
// per-browser convenience, so localStorage (which can throw) is enough.
const NUDGE_START_DAYS = 28;
const NUDGE_AGAIN_DAYS = 14;
const NUDGE_END_DAYS_AFTER = 21; // exam periods run past the last class
const nudgeKey = (examId) => `timetify:exam-date-nudge:${examId}`;
// Days-before-end at which this exam's nudge shows (again).
const readNudgeFrom = (examId) => {
  try {
    const v = window.localStorage.getItem(nudgeKey(examId));
    return v == null ? NUDGE_START_DAYS : Number(v);
  } catch {
    return NUDGE_START_DAYS;
  }
};

export default function ExamDateNudge({ courses = [], className = "" }) {
  const [snoozed, setSnoozed] = useState({}); // examId → next show-from, this session
  const items = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const out = [];
    courses.forEach((c) => {
      if (!c.end_date) return;
      const daysLeft = Math.round((new Date(`${c.end_date}T00:00:00`) - today) / 86400000);
      if (daysLeft > NUDGE_START_DAYS || daysLeft < -NUDGE_END_DAYS_AFTER) return;
      (c.exams || []).forEach((e) => {
        if (e.is_completed) return;
        const tba = !e.exam_date;
        if (!tba && !(e.date_is_estimate && wallClock(e.exam_date).date >= today)) return;
        if (daysLeft > (snoozed[e.id] ?? readNudgeFrom(e.id))) return;
        out.push({
          id: e.id,
          daysLeft,
          courseId: c.course_id,
          code: baseCode(c),
          topic: e.exam_topic,
          estimate: tba ? null : e.exam_date.slice(0, 10),
        });
      });
    });
    return out;
  }, [courses, snoozed]);

  if (items.length === 0) return null;

  const snooze = (it) => {
    // First snooze waits for the two-week mark; after that, stop asking.
    const next = it.daysLeft > NUDGE_AGAIN_DAYS ? NUDGE_AGAIN_DAYS : -Infinity;
    try {
      window.localStorage.setItem(nudgeKey(it.id), String(next));
    } catch {
      // storage blocked — the snooze lasts for this visit only
    }
    setSnoozed((s) => ({ ...s, [it.id]: next }));
  };

  return (
    <section aria-label="Exam dates not announced" className={`bg-white rounded-3xl shadow-float p-[18px] flex flex-col gap-3 ${className}`}>
      <div className="flex flex-col gap-1">
        <span className="flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.08em] text-ink-60">
          <Marker kind="exam" size={10} /> Exam dates still TBA
        </span>
        <p className="m-0 text-[15px] leading-normal text-ink-60">
          Exam schedules usually come out around now. Add the dates so they show on your week.
        </p>
      </div>
      {items.map((it) => (
        <div key={it.id} className="flex flex-col gap-1 pt-3 border-t border-ink-15">
          <span className="text-base font-semibold">{it.courseId} · {it.topic}</span>
          <span className="font-mono text-xs text-ink-60">{it.estimate ? `Estimated ${it.estimate}` : "Date not announced"}</span>
          <div className="flex items-center gap-4 mt-1">
            <Link to={`/class/${encodeURIComponent(it.code)}?edit=1`} className="min-h-[44px] inline-flex items-center text-[15px] font-semibold text-cobalt hover:text-ink">
              Add the date
            </Link>
            <button type="button" onClick={() => snooze(it)} className="min-h-[44px] text-[15px] text-ink-60 hover:text-ink">
              {it.daysLeft > NUDGE_AGAIN_DAYS ? "Remind me later" : "Don’t remind me"}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
