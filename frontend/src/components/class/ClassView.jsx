import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "@/components/shared/brand";
import { CourseCalendarExportModal } from "@/components/add/CalendarExport";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { CourseTile, ItemRow } from "./class-ui";
import { courseItems, scheduleLine, upcoming, weeksWithCurrent } from "./course-summary";

const Stat = ({ value, label, wide, first }) => (
  <div className={`flex flex-col gap-0.5 ${first ? "" : "border-l border-ink-15"}`}>
    <span className={`t-display leading-none ${wide ? "text-[32px]" : "text-[26px]"}`}>{value}</span>
    <span className={`text-ink-60 ${wide ? "text-[13px]" : "text-xs"}`}>{label}</span>
  </div>
);

const shortDate = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });

function Topics({ course, today, wide }) {
  const { weeks, currentIndex, thisWeekIndex, total } = weeksWithCurrent(course, today);
  const [showAll, setShowAll] = useState(false);
  if (!weeks.length) return null;
  // Show a few weeks of context before this one; the rest is one tap away.
  const start = showAll ? 0 : Math.max(0, currentIndex - 3);
  const visible = weeks.slice(start);
  const first = visible[0]?.week_number;
  const last = visible[visible.length - 1]?.week_number;
  return (
    <section className={wide ? "bg-white rounded-3xl shadow-float box-border p-[22px] flex flex-col" : "flex flex-col border-t border-ink-15 pt-4"} aria-labelledby="topics">
      <div className="flex items-baseline justify-between pb-1.5">
        <h2 id="topics" className={`t-display m-0 font-bold ${wide ? "text-[28px]" : "text-2xl"}`}>Topics</h2>
        <span className="text-sm text-ink-60">
          {first === last ? `Week ${first}` : `Weeks ${first}–${last}`} of {total}
        </span>
      </div>
      {visible.map((w, i) => {
        const current = start + i === thisWeekIndex;
        return (
          <div key={w.id} className="flex items-center gap-3.5 min-h-[48px] border-b-[1.5px] border-dotted border-ink-15" aria-current={current ? "date" : undefined}>
            <span className="w-8 inline-flex">
              {current ? (
                <span className="w-[22px] h-[22px] rounded-full bg-cobalt text-white inline-flex items-center justify-center" aria-hidden="true">
                  <Icon name="chevR" size={14} stroke={2.4} />
                </span>
              ) : (
                <span className="font-mono text-[13px] text-ink-60">W{w.week_number}</span>
              )}
            </span>
            <span className={`flex-1 min-w-0 text-base ${current ? "font-semibold text-cobalt" : "text-ink"}`}>
              {current && <span className="sr-only">Week {w.week_number}, this week: </span>}
              {w.week_topic}
            </span>
            <span className="font-mono text-xs text-ink-60 w-[52px] shrink-0">{shortDate(w.date)}</span>
            {current && <span className="font-mono text-xs text-cobalt shrink-0">This week</span>}
          </div>
        );
      })}
      {start > 0 && (
        <button type="button" onClick={() => setShowAll(true)} className="self-start mt-2 min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
          Show earlier weeks
        </button>
      )}
    </section>
  );
}

function ComingUp({ items, today, wide, onAddDate }) {
  const [showAll, setShowAll] = useState(false);
  const list = upcoming(items, today);
  const shown = showAll ? list : list.slice(0, 3);
  return (
    <section className={wide ? "bg-white rounded-3xl shadow-float box-border p-[22px] flex flex-col gap-3.5" : "flex flex-col gap-3 border-t border-ink-15 pt-4"} aria-labelledby="class-coming-up">
      <div className="flex items-baseline justify-between">
        <h2 id="class-coming-up" className={`t-display m-0 font-bold ${wide ? "text-[28px]" : "text-2xl"}`}>Coming up</h2>
        {list.length > 3 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
            {showAll ? "Show less" : "View all"}
          </button>
        )}
      </div>
      {list.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">No exams or deadlines coming up.</p>
      ) : (
        shown.map((it) => <ItemRow key={it.key} item={it} today={today} size={wide ? "lg" : "md"} onAddDate={onAddDate} />)
      )}
    </section>
  );
}

/** Read-only class page (the editor lives in class.jsx). */
export default function ClassView({ course, courses, color, today, onEdit }) {
  const wide = useBreakpoint("md");
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const items = courseItems(course, courses);
  const { weeks, currentIndex, total } = weeksWithCurrent(course, today);
  const exams = items.filter((i) => i.kind === "exam").length;
  const deadlines = items.filter((i) => i.kind === "deadline").length;
  const sched = scheduleLine(course, courses, { withEnd: true });

  return (
    <div className="max-w-[1280px] mx-auto w-full box-border px-5 md:px-8 pt-3.5 md:pt-2 pb-28 md:pb-14">
      <div className={`flex flex-wrap ${wide ? "gap-10" : "gap-4"}`}>
        <div className="flex-[1_1_420px] min-w-0 flex flex-col gap-4 md:gap-5">
          {wide ? (
            <Link to="/class" className="self-start min-h-[44px] inline-flex items-center gap-1.5 text-[15px] font-semibold text-ink">
              <Icon name="chevL" size={20} stroke={2} /> Your classes
            </Link>
          ) : (
            <Link to="/class" aria-label="Back to classes" className="self-start w-11 h-11 -ml-3 inline-flex items-center justify-center text-ink">
              <Icon name="chevL" size={22} stroke={2} />
            </Link>
          )}
          {wide ? (
            <div className="w-full max-w-[420px] aspect-[21/20] rounded-3xl overflow-hidden">
              <CourseTile color={color} size="100%" radius={24} />
            </div>
          ) : (
            <CourseTile color={color} size={220} radius={18} />
          )}
          <div className="flex flex-col gap-1.5 md:gap-2">
            <h1 className={`t-display m-0 font-bold ${wide ? "text-[60px] leading-[0.95]" : "text-[40px] leading-[0.98]"}`}>
              {course.course_name || course.course_id}
            </h1>
            <p className={`m-0 text-ink-60 ${wide ? "text-base" : "text-[15px]"}`}>{[course.course_id, sched].filter(Boolean).join(" · ")}</p>
            {course.classroom && <p className={`m-0 text-ink-60 ${wide ? "text-base" : "text-[15px]"}`}>Room {course.classroom}</p>}
          </div>
          <div className={`grid grid-cols-3 text-center ${wide ? "py-3.5 border-y border-ink-15" : "py-1"}`}>
            <Stat first wide={wide} value={exams} label={exams === 1 ? "Exam" : "Exams"} />
            <Stat wide={wide} value={deadlines} label={deadlines === 1 ? "Assignment" : "Assignments"} />
            <Stat
              wide={wide}
              value={weeks.length ? `${currentIndex >= 0 ? weeks[currentIndex].week_number : 0}/${total}` : "—"}
              label="Weeks"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => navigate("/add-event")}
              className={`${wide ? "min-h-[48px] px-5" : "min-h-[44px] px-[18px]"} rounded-full bg-ink text-sand text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-black`}
            >
              <Icon name="plus" size={18} stroke={2} /> Study session
            </button>
            <button
              type="button"
              onClick={() => setExporting(true)}
              aria-label="Export to calendar"
              className={`${wide ? "min-h-[48px] px-5" : "min-h-[44px] px-[18px]"} rounded-full border-[1.5px] border-ink text-ink text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-ink-8`}
            >
              <Icon name="calendar" size={18} stroke={2} />
              {/* The full label doesn't fit beside the other two on a phone. */}
              {wide ? "Export to calendar" : "Export"}
            </button>
            <button
              type="button"
              onClick={onEdit}
              aria-label="Edit course"
              className="w-11 h-11 rounded-full bg-white text-ink shadow-float inline-flex items-center justify-center hover:bg-paper"
            >
              <Icon name="edit" size={20} stroke={2} />
            </button>
          </div>
        </div>

        <div className={`flex-[1.2_1_480px] min-w-0 flex flex-col ${wide ? "gap-6 pt-[52px]" : "gap-5"}`}>
          <ComingUp items={items} today={today} wide={wide} onAddDate={onEdit} />
          <Topics course={course} today={today} wide={wide} />
        </div>
      </div>
      {exporting && <CourseCalendarExportModal course={course} onClose={() => setExporting(false)} />}
    </div>
  );
}
