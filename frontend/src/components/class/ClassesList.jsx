import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Icon, ProfileAvatar } from "@/components/shared/brand";
import { T } from "@/components/shared/tokens";
import { MobileBell } from "@/components/application/app-navigation/mobile-top-bar";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { courseColorMap, baseCode } from "@/utils/course-colors";
import { termOn } from "@/components/week/schedule-model";
import { Tag } from "@/components/week/week-ui";
import { CourseTile, ItemRow } from "./class-ui";
import { cardTag, courseItems, matchesSearch, scheduleLine, topLevelCourses, upcoming } from "./course-summary";

const ClockIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
  </svg>
);
const PinIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
    <path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" />
  </svg>
);

function SearchField({ value, onChange, className = "" }) {
  return (
    <label className={`flex items-center gap-2.5 min-h-[46px] md:min-h-[48px] px-4 rounded-full bg-[#ECE6DA] text-ink-60 focus-within:ring-2 focus-within:ring-cobalt/30 ${className}`}>
      <Icon name="search" size={20} stroke={2} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search classes, topics, exams"
        aria-label="Search classes"
        className="flex-1 min-w-0 border-0 bg-transparent text-[15px] md:text-base text-ink outline-none placeholder:text-ink-60 focus:ring-0 p-0"
      />
    </label>
  );
}

function CourseCard({ course, courses, color, today, wide }) {
  const tag = cardTag(courseItems(course, courses), today);
  const tile = (
    <div className="relative shrink-0">
      <CourseTile color={color} size={wide ? 104 : 84} radius={wide ? 18 : 14} />
      {tag && (
        <span className="absolute left-1/2 -translate-x-1/2" style={{ bottom: wide ? -9 : -8 }}>
          <Tag tone={tag.tone}>{tag.text}</Tag>
        </span>
      )}
    </div>
  );
  const sched = scheduleLine(course, courses);
  const body = (
    <div className="flex-1 min-w-0 flex flex-col gap-[3px] md:gap-1">
      <span className="text-xs text-ink-60">{course.course_id}</span>
      <span className={`font-semibold leading-[1.2] ${wide ? "text-[19px]" : "text-[17px]"}`}>{course.course_name || course.course_id}</span>
      {sched && <span className={`flex items-center gap-1.5 text-ink-60 ${wide ? "text-sm" : "text-[13px]"}`}><ClockIcon />{sched}</span>}
      {course.classroom && <span className={`flex items-center gap-1.5 text-ink-60 ${wide ? "text-sm" : "text-[13px]"}`}><PinIcon />Room {course.classroom}</span>}
    </div>
  );
  return (
    <Link
      to={`/class/${encodeURIComponent(baseCode(course))}`}
      className={
        wide
          ? "bg-white rounded-3xl shadow-float box-border p-[18px] flex items-center gap-[18px] text-ink hover:shadow-[0_10px_28px_rgba(23,22,26,0.14)] transition-shadow"
          : "flex items-center gap-3.5 pt-3.5 pb-[18px] text-ink border-t border-ink-15 first:border-t-0"
      }
    >
      {tile}
      {body}
    </Link>
  );
}

export default function ClassesList({ courses, loading, currentUser, respondToFriendRequest, respondToEventInvite, today }) {
  const wide = useBreakpoint("md");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const colors = useMemo(() => courseColorMap(courses), [courses]);
  const parents = topLevelCourses(courses);
  const shown = parents.filter((c) => matchesSearch(c, courses, query));
  const term = termOn(courses, today);

  const comingUp = upcoming(parents.flatMap((c) => courseItems(c, courses)), today).filter((i) => i.date);
  const comingUpShown = showAll ? comingUp : comingUp.slice(0, 4);

  const heading = (
    <div className="flex flex-col gap-1">
      {wide && (
        <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">
          {[term?.label, `${parents.length} class${parents.length === 1 ? "" : "es"}`].filter(Boolean).join(" · ")}
        </span>
      )}
      <h1 className={`t-display m-0 leading-none ${wide ? "text-[48px]" : "text-[26px]"}`}>Your classes</h1>
    </div>
  );

  return (
    <div className="max-w-[1280px] mx-auto w-full box-border px-4 md:px-8 pt-3.5 md:pt-2 pb-28 md:pb-14 flex flex-col gap-6">
      {wide ? (
        <div className="flex flex-wrap items-end justify-between gap-4">
          {heading}
          <SearchField value={query} onChange={setQuery} className="flex-[0_1_420px]" />
        </div>
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <Link to="/profile" className="flex items-center gap-2.5 text-ink min-w-0" aria-label="Profile">
              <ProfileAvatar
                profilePictureUrl={currentUser?.profile_picture_url}
                name={(currentUser?.username || "?")[0].toUpperCase()}
                bg={T.cobalt}
                fg={T.sand}
                size={40}
              />
              <span className="text-[22px] font-semibold truncate">{currentUser?.username}</span>
            </Link>
            <MobileBell currentUser={currentUser} onRespondToRequest={respondToFriendRequest} onRespondToEventInvite={respondToEventInvite} />
          </div>
          <SearchField value={query} onChange={setQuery} />
          {heading}
        </div>
      )}

      {loading && !parents.length ? (
        <div className={wide ? "grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-[18px]" : "flex flex-col gap-4"}>
          {[0, 1, 2].map((i) => <div key={i} className="h-[120px] rounded-3xl bg-ink-8 animate-pulse" />)}
        </div>
      ) : !parents.length ? (
        <div className="bg-white rounded-3xl shadow-float p-8 flex flex-col items-center text-center gap-3">
          <h2 className="t-display m-0 text-[28px]">No classes yet</h2>
          <p className="m-0 text-base text-ink-60 max-w-sm">Drop in a syllabus and we’ll build your week: classes, exams, deadlines and weekly topics.</p>
          <Link to="/Add" className="mt-2 min-h-[48px] px-5 rounded-full bg-cobalt text-white text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-cobalt-dark">
            <Icon name="plus" size={18} stroke={2} /> Add a course
          </Link>
        </div>
      ) : !shown.length ? (
        <p className="m-0 text-base text-ink-60">No classes match “{query.trim()}”.</p>
      ) : (
        <div className={wide ? "grid grid-cols-[repeat(auto-fill,minmax(340px,1fr))] gap-[18px]" : "flex flex-col"}>
          {shown.map((c) => (
            <CourseCard key={c.id} course={c} courses={courses} color={colors[baseCode(c)]} today={today} wide={wide} />
          ))}
        </div>
      )}

      {!query && comingUp.length > 0 && (
        <section className="flex flex-col gap-3.5" aria-labelledby="coming-up">
          <div className="flex items-baseline justify-between">
            <h2 id="coming-up" className={`t-display m-0 ${wide ? "text-[28px]" : "text-2xl"}`}>Coming up</h2>
            {comingUp.length > 4 && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
                {showAll ? "Show less" : "View all"}
              </button>
            )}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-3.5">
            {comingUpShown.map((it) => (
              <div key={it.key} className="bg-white rounded-3xl shadow-float box-border px-4 py-3.5">
                <ItemRow item={it} today={today} withCode />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
