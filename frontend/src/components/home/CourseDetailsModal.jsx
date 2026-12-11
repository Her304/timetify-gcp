import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { T, Lens, ProfileAvatar } from "@/components/shared/brand";
import Sheet, { CloseButton } from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";
import { CourseTile, ItemRow } from "@/components/class/class-ui";
import { courseItems, upcoming, weeksWithCurrent } from "@/components/class/course-summary";
import { startOfDay } from "@/components/week/dates";
import { baseCode } from "@/utils/course-colors";

const hm = (t) => String(t || "").slice(0, 5);
const DAY_LONG = { MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday" };
const dayName = (k) => DAY_LONG[String(k || "").toUpperCase().slice(0, 3)] || k || "";
const isMe = (o, user) => o === "Me" || (user && o === user.username);
const initial = (name) => (name?.[0] || "?").toUpperCase();

// The course this calendar block belongs to (its parent when it's a section).
function findCourse(entry, courses) {
  const code = entry.baseCourse || entry.courseId;
  return (
    courses.find((c) => !c.parent_course && c.course_id === code) ||
    courses.find((c) => c.course_id === entry.courseId) ||
    null
  );
}

// One class in an overlap list (several classes at the same time).
const ClassChoice = ({ entry, color, active, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(entry)}
    aria-pressed={active}
    className={`w-full min-h-[56px] flex items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${
      active ? "bg-ink text-sand" : "bg-white text-ink shadow-float hover:bg-paper"
    }`}
  >
    <span className="w-9 h-9 rounded-full shrink-0" style={{ background: color || T.chip, boxShadow: "inset 0 0 0 1.5px rgba(23,22,26,.2)" }} aria-hidden="true" />
    <span className="min-w-0 flex flex-col">
      <span className="font-mono text-[13px] tracking-[0.04em]">{entry.courseId}</span>
      <span className={`text-[13px] truncate ${active ? "text-sand/75" : "text-ink-60"}`}>{entry.location || `${hm(entry.startStr)}–${hm(entry.endStr)}`}</span>
    </span>
  </button>
);

function Details({ entry, course, courses, color, currentUser, picByUsername, today }) {
  const name = course?.course_name || entry.courseName || entry.course;
  const items = course ? upcoming(courseItems(course, courses), today).slice(0, 4) : [];
  const week = course ? weeksWithCurrent(course, today) : null;
  const current = week && week.thisWeekIndex >= 0 ? week.weeks[week.thisWeekIndex] : null;
  const owners = entry.owners || [];
  const others = owners.filter((o) => !isMe(o, currentUser));
  const mine = owners.some((o) => isMe(o, currentUser));
  const shared = mine && others.length > 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <CourseTile color={color || T.chip} size={72} radius={16} />
        <div className="min-w-0 flex flex-col gap-0.5">
          <span className="font-mono text-[13px] tracking-[0.04em] text-ink-60">{entry.courseId}</span>
          <h2 className="t-display m-0 text-[28px] leading-[1.05] break-words">{name}</h2>
        </div>
      </div>

      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
        <dt className="text-ink-60">When</dt>
        <dd className="m-0">{dayName(entry.dayKey)} <span className="font-mono">{hm(entry.startStr)}–{hm(entry.endStr)}</span></dd>
        {entry.location && (
          <>
            <dt className="text-ink-60">Where</dt>
            <dd className="m-0">{entry.location}</dd>
          </>
        )}
        {current && (
          <>
            <dt className="text-ink-60">This week</dt>
            <dd className="m-0"><span className="font-semibold">Week {current.week_number}:</span> {current.week_topic}</dd>
          </>
        )}
      </dl>

      {owners.length > 0 && (mine ? others.length > 0 : true) && (
        <section aria-labelledby="cd-who" className="flex flex-col gap-2">
          <h3 id="cd-who" className="m-0 text-sm font-semibold inline-flex items-center gap-1.5">
            {shared && <Lens size={14} />}
            {shared ? "Shared with friends" : mine ? "Who's in this" : "Your friends' class"}
          </h3>
          <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
            {owners.slice(0, 8).map((o, i) => {
              const me = isMe(o, currentUser);
              return (
                <li key={`${o}-${i}`} className="inline-flex items-center gap-2 min-h-[36px] pl-1 pr-3 rounded-full bg-white border border-ink-15 text-sm">
                  <ProfileAvatar
                    profilePictureUrl={me ? currentUser?.profile_picture_url : picByUsername[o]}
                    name={initial(me ? currentUser?.username : o)}
                    size={28}
                    bg={me ? T.cobalt : T.friend}
                    fg={me ? T.sand : T.ink}
                  />
                  {me ? "You" : o}
                </li>
              );
            })}
            {owners.length > 8 && <li className="text-sm text-ink-60 self-center">+{owners.length - 8} more</li>}
          </ul>
        </section>
      )}

      {items.length > 0 && (
        <section aria-labelledby="cd-coming" className="flex flex-col gap-3 border-t border-ink-15 pt-4">
          <h3 id="cd-coming" className="t-display m-0 text-xl">Coming up</h3>
          {items.map((it) => <ItemRow key={it.key} item={it} today={today} />)}
        </section>
      )}

      {course && mine && (
        <Link to={`/class/${encodeURIComponent(baseCode(course))}`} className={btnClass("ink", "self-start")}>
          Open class page
        </Link>
      )}
    </div>
  );
}

/**
 * Pop-up for a class block on the Week screen. `cluster` is one entry, or
 * several when classes overlap (then a list to pick from). Course data and
 * colours come from the Week screen, so nothing is refetched here.
 */
export default function CourseDetailsModal({ cluster = [], courses = [], colors = {}, currentUser, picByUsername = {}, onClose }) {
  const [selected, setSelected] = useState(cluster[0] || null);
  const today = useMemo(() => startOfDay(new Date()), []);
  if (!selected) return null;
  const isCluster = cluster.length > 1;
  const colorOf = (e) => colors[e.baseCourse] || colors[e.courseId];
  const course = findCourse(selected, courses);

  return (
    <Sheet
      label={isCluster ? `${cluster.length} classes at this time` : "Class details"}
      onClose={onClose}
      size={isCluster ? "lg" : "md"}
      header={
        <div className="flex items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-3">
          <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">
            {isCluster ? `${cluster.length} classes at this time` : "Class"}
          </span>
          <CloseButton onClick={onClose} />
        </div>
      }
    >
      <div className={isCluster ? "grid gap-5 grid-cols-1 sm:grid-cols-[190px_1fr]" : ""}>
        {isCluster && (
          <div className="flex flex-col gap-2">
            {cluster.map((c, i) => (
              <ClassChoice key={`${c.courseId}-${i}`} entry={c} color={colorOf(c)} active={selected === c} onSelect={setSelected} />
            ))}
          </div>
        )}
        <Details
          entry={selected}
          course={course}
          courses={courses}
          color={colorOf(selected)}
          currentUser={currentUser}
          picByUsername={picByUsername}
          today={today}
        />
      </div>
    </Sheet>
  );
}
