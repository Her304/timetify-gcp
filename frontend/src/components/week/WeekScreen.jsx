import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useBreakpoint } from "@/hooks/use-breakpoint";
import { MobileBell } from "@/components/application/app-navigation/mobile-top-bar";
import CourseDetailsModal from "@/components/home/CourseDetailsModal";
import EventDetailsModal from "@/components/events/EventDetailsModal";
import ConflictSheet from "@/components/events/ConflictSheet";
import { courseColorMap, rememberCourseColors, seedCourseColors, tint } from "@/utils/course-colors";
import {
  addDays, isoDate, mondayOf, monthGridDays, monthYear, parseIsoDate, sameDay, startOfDay,
  weekDays, weekRangeLabel, weekdayLong,
} from "./dates";
import { buildIndex, nextClass, termOn, thisWeek, toCourseModalEntry, untilLabel } from "./schedule-model";
import { useMyCourses, useScheduleData } from "./useScheduleData";
import { Legend, MonthPicker, PrevNext, SectionHead, TodayButton, ViewSwitch } from "./week-ui";
import WeekGrid from "./WeekGrid";
import MonthView from "./MonthView";
import { DayAgenda, NextClassHero, WeekStrip } from "./DayView";
import { DueCard, ExamCard, InviteRsvp, PlanCard, SkippedCard, ThisWeekStrip } from "./ThisWeekCards";
import ExamDateNudge from "./ExamDateNudge";
import FriendFilter from "./FriendFilter";
import { loadFilter, normaliseFilter, saveFilter, showsFriend } from "./friend-filter";

const VIEWS = ["day", "week", "month"];

// Ticks every 30 s so "Next class in …" and the now-line stay current.
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30 * 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/**
 * The Week screen at `/`: Day, Week and Month views of my classes, events,
 * exams and deadlines. View and date live in the URL (?view=week&date=…) so
 * back/forward and shared links work. Phones open on Day, wider screens on
 * Week.
 */
export default function WeekScreen({
  allClasses = [],
  events,
  scheduleSkips,
  currentUser,
  friendsList = [],
  picByUsername = {},
  onEventsChanged,
  respondToEventInvite,
  respondToFriendRequest,
}) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const wide = useBreakpoint("md");
  const now = useNow();
  const today = startOfDay(now);

  const view = VIEWS.includes(params.get("view")) ? params.get("view") : wide ? "week" : "day";
  const date = parseIsoDate(params.get("date")) || today;

  const go = (next) => {
    const p = new URLSearchParams(params);
    if (next.view) p.set("view", next.view);
    if (next.date) {
      if (isoDate(next.date) === isoDate(today)) p.delete("date");
      else p.set("date", isoDate(next.date));
    }
    setParams(p, { replace: true });
  };

  // Weeks to load: what's on screen, plus this week and next for the cards.
  const dateIso = isoDate(date);
  const todayIso = isoDate(today);
  const mondays = useMemo(() => {
    const d = parseIsoDate(dateIso);
    const t = parseIsoDate(todayIso);
    const set = new Set([isoDate(mondayOf(t)), isoDate(addDays(mondayOf(t), 7))]);
    if (view === "month") monthGridDays(d).filter((x) => x.getDay() === 1).forEach((x) => set.add(isoDate(x)));
    else set.add(isoDate(mondayOf(d)));
    return [...set].sort();
  }, [view, dateIso, todayIso]);

  // ── Whose schedules to show ("Showing": Just me / All friends / chosen) ──
  // Remembered per account on this device (friend-filter.js).
  const userId = currentUser?.id;
  const [stored, setStored] = useState(() => ({ userId, filter: loadFilter(userId) }));
  const filter = stored.userId === userId ? stored.filter : loadFilter(userId);
  const setFilter = (next) => {
    const clean = normaliseFilter(next);
    saveFilter(userId, clean);
    setStored({ userId, filter: clean });
  };
  const showFriend = useCallback((username) => showsFriend(filter, username), [filter]);
  const friends = useMemo(
    () =>
      (friendsList || [])
        .map((f) => f.friend_details)
        .filter((d) => d?.username)
        .map((d) => ({ username: d.username, picture: d.profile_picture_url || null }))
        .sort((a, b) => a.username.localeCompare(b.username, undefined, { sensitivity: "base" })),
    [friendsList]
  );

  const courses = useMyCourses();
  const data = useScheduleData(mondays, { events, scheduleSkips });
  const colors = useMemo(
    () => (courses.length ? courseColorMap(courses) : seedCourseColors(allClasses)),
    [courses, allClasses]
  );
  useEffect(() => { if (courses.length) rememberCourseColors(colors); }, [courses, colors]);
  const index = useMemo(
    () => buildIndex({ classes: allClasses, courses, events: data.events, skips: data.skips, colors, showFriend }),
    [allClasses, courses, data.events, data.skips, colors, showFriend]
  );

  const next = nextClass(index, now);
  const nextLabel = untilLabel(next, now);
  const week = thisWeek(index, now);
  const term = termOn(courses, date);
  const heroTint = next?.item.color;

  // ── Modals ──
  const [courseCluster, setCourseCluster] = useState(null);
  const [eventCluster, setEventCluster] = useState(null);
  const [inviteConflict, setInviteConflict] = useState(null); // { item, conflicts }
  const [rsvpBusy, setRsvpBusy] = useState(false);

  const openItem = (it) => {
    if (it.kind === "class") setCourseCluster([toCourseModalEntry(it)]);
    else if (it.kind === "event") setEventCluster([{ ...it.raw, start: it.start, end: it.end }]);
    else navigate(`/class/${encodeURIComponent(it.code)}`);
  };
  const openCourse = (it) => navigate(`/class/${encodeURIComponent(it.code)}`);
  const planStudy = () => navigate("/add-event");

  const respond = async (item, action, resolution) => {
    if (!respondToEventInvite || !item.raw.my_invite_id) return;
    setRsvpBusy(true);
    const r = await respondToEventInvite(item.raw.my_invite_id, action, resolution);
    setRsvpBusy(false);
    if (action === "accept" && r && !r.ok && r.data?.error === "overlap") {
      setInviteConflict({ item, conflicts: Array.isArray(r.data.conflicts) ? r.data.conflicts : [] });
      return;
    }
    // App's respondToEventInvite already refetches events on success.
    setInviteConflict(null);
  };

  // ── Header copy per view ──
  const step = (n) => {
    if (view === "day") return go({ date: addDays(date, n) });
    if (view === "week") return go({ date: addDays(date, 7 * n) });
    return go({ date: new Date(date.getFullYear(), date.getMonth() + n, 1) });
  };
  const unit = view === "day" ? "day" : view === "week" ? "week" : "month";
  let eyebrow;
  let title;
  if (view === "day") {
    eyebrow = [monthYear(date), term && `Week ${term.week}`].filter(Boolean).join(" · ");
    title = `${weekdayLong(date)} ${date.getDate()}`;
  } else if (view === "week") {
    const t = termOn(courses, mondayOf(date)) || term;
    eyebrow = [t && `Week ${t.week}`, mondayOf(date).getFullYear()].filter(Boolean).join(" · ");
    title = weekRangeLabel(mondayOf(date));
  } else {
    const grid = monthGridDays(date);
    const first = termOn(courses, grid.find((d) => termOn(courses, d)) || date);
    const lastDay = [...grid].reverse().find((d) => termOn(courses, d));
    const last = lastDay ? termOn(courses, lastDay) : null;
    eyebrow = null;
    title = first && last ? `${first.label} · weeks ${first.week}–${last.week}` : monthYear(date);
  }

  const switcher = (
    <ViewSwitch view={view} onChange={(v) => go({ view: v })} translucent={!wide && view === "day"} className={wide ? "w-[220px] !h-12 !p-1" : "flex-1 min-w-0"} />
  );
  const picker = <MonthPicker date={date} onPick={(d) => go({ date: d })} />;
  // Is today inside what's on screen?
  const showsToday =
    view === "day" ? sameDay(date, today)
    : view === "week" ? sameDay(mondayOf(date), mondayOf(today))
    : date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth();
  const goToday = () => go({ date: today });

  const legendColor = Object.values(colors)[0];
  const showing = <FriendFilter friends={friends} filter={filter} onChange={setFilter} />;

  // ── Phone ──
  if (!wide) {
    const tinted = view === "day" && heroTint;
    return (
      <div className="flex flex-col pb-28">
        <header
          className="relative z-20 flex flex-col gap-3.5 pt-3.5 pb-[22px]"
          style={{
            borderRadius: "0 0 50% 50% / 0 0 30px 30px",
            ...(tinted ? { background: `linear-gradient(180deg, ${tint(heroTint, 0.45)} 0%, ${tint(heroTint, 0.72)} 100%)` } : {}),
          }}
        >
          <div className="px-4 flex flex-col gap-3.5">
            <div className="flex items-center gap-2.5">
              {picker}
              {switcher}
              <MobileBell currentUser={currentUser} onRespondToRequest={respondToFriendRequest} onRespondToEventInvite={respondToEventInvite} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex flex-col gap-0.5">
                {eyebrow && <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">{eyebrow}</span>}
                <h1 className={`t-display m-0 leading-[1.05] truncate ${showsToday ? "text-[28px]" : "text-2xl"}`}>{title}</h1>
              </div>
              {/* Month on a phone navigates from the month picker, as designed,
                  so the term title has room. */}
              <div className="flex gap-2 shrink-0">
                {/* Phones only have room for Today once you've moved away from it. */}
                {!showsToday && <TodayButton onClick={goToday} />}
                {view !== "month" && <PrevNext unit={unit} onPrev={() => step(-1)} onNext={() => step(1)} />}
              </div>
            </div>
          </div>
          {view === "day" && (
            <>
              <WeekStrip days={weekDays(mondayOf(date))} index={index} now={now} selected={date} onSelect={(d) => go({ date: d })} />
              <NextClassHero next={next} label={nextLabel} className="items-center text-center px-5 pt-1.5" />
            </>
          )}
        </header>

        {friends.length > 0 && <div className="px-4 pt-3.5">{showing}</div>}

        {view === "day" && (
          <>
            <SectionHead title="This week" className="px-5 pt-[18px] pb-2.5" />
            <ThisWeekStrip week={week} now={now} onPlan={planStudy} onOpenEvent={openItem} onOpenCourse={openCourse} />
            <DayAgenda index={index} date={date} now={now} nextLabel={nextLabel} onOpenItem={openItem} className="px-5 pt-[18px]" />
            <ExamDateNudge courses={courses} className="mx-5 mt-6" />
          </>
        )}
        {view === "week" && (
          <div className="px-2 pt-2.5">
            <WeekGrid days={weekDays(mondayOf(date))} index={index} now={now} compact onOpenClass={openItem} onOpenEvent={openItem} onOpenExam={openItem} />
            <Legend classColor={legendColor} className="px-2 pt-3 !text-xs" />
          </div>
        )}
        {view === "month" && (
          <div className="px-3 pt-3">
            <MonthView anchor={date} selected={date} index={index} now={now} onSelect={(d) => go({ date: d })} onOpenItem={openItem} />
          </div>
        )}
        {modals()}
      </div>
    );
  }

  // ── Tablet / desktop ──
  return (
    <div className="max-w-[1280px] mx-auto w-full box-border px-4 md:px-8 pt-2 pb-14 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1 min-w-0">
          {eyebrow && <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">{eyebrow}</span>}
          <h1 className="t-display m-0 text-[48px] leading-none">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {picker}
          {switcher}
          <TodayButton onClick={goToday} current={showsToday} />
          <PrevNext unit={unit} onPrev={() => step(-1)} onNext={() => step(1)} />
        </div>
      </div>

      {showing}

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex-[999_1_700px] min-w-0 bg-white rounded-3xl shadow-float box-border p-5">
          {view === "week" && (
            <>
              <div className="overflow-x-auto">
                <div className="min-w-[660px]">
                  <WeekGrid days={weekDays(mondayOf(date))} index={index} now={now} onOpenClass={openItem} onOpenEvent={openItem} onOpenExam={openItem} />
                </div>
              </div>
              <Legend classColor={legendColor} className="pt-3.5" />
            </>
          )}
          {view === "day" && (
            <div className="flex flex-col gap-5">
              <WeekStrip days={weekDays(mondayOf(date))} index={index} now={now} selected={date} onSelect={(d) => go({ date: d })} />
              <DayAgenda index={index} date={date} now={now} nextLabel={nextLabel} onOpenItem={openItem} />
            </div>
          )}
          {view === "month" && (
            <MonthView anchor={date} selected={date} index={index} now={now} onSelect={(d) => go({ date: d })} onOpenItem={openItem} title={title} />
          )}
        </div>

        <aside aria-label="This week" className="flex-[1_1_300px] min-w-0 flex flex-col gap-4">
          <section
            className="rounded-[28px] p-[22px]"
            style={{ background: heroTint ? `linear-gradient(180deg, ${tint(heroTint, 0.45)} 0%, ${tint(heroTint, 0.72)} 100%)` : "#E9E3D7" }}
          >
            <NextClassHero next={next} label={nextLabel} size="md" />
          </section>
          {week.invites[0] && (
            <InviteRsvp
              item={week.invites[0]}
              busy={rsvpBusy}
              onAccept={() => respond(week.invites[0], "accept")}
              onDecline={() => respond(week.invites[0], "decline")}
              onOpen={() => openItem(week.invites[0])}
            />
          )}
          <section className="grid grid-cols-2 gap-2.5">
            {week.exams[0] && <ExamCard item={week.exams[0]} now={now} wide onOpen={() => openCourse(week.exams[0])} />}
            {week.due[0] && <DueCard item={week.due[0]} now={now} wide onOpen={() => openCourse(week.due[0])} />}
            {week.skipped[0] && <SkippedCard item={week.skipped[0]} wide />}
            <PlanCard wide onClick={planStudy} />
          </section>
          <ExamDateNudge courses={courses} />
        </aside>
      </div>
      {modals()}
    </div>
  );

  function modals() {
    return (
      <>
        {courseCluster && (
          <CourseDetailsModal
            cluster={courseCluster}
            courses={courses}
            colors={colors}
            currentUser={currentUser}
            picByUsername={picByUsername}
            onClose={() => setCourseCluster(null)}
          />
        )}
        {eventCluster && (
          <EventDetailsModal
            cluster={eventCluster}
            currentUser={currentUser}
            onClose={() => setEventCluster(null)}
            onChanged={onEventsChanged}
          />
        )}
        {inviteConflict && (
          <ConflictSheet
            variant="self"
            conflicts={inviteConflict.conflicts}
            currentUserId={currentUser?.id}
            busy={rsvpBusy}
            declineLabel="Decline invite"
            onSkip={() => respond(inviteConflict.item, "accept", "skip")}
            onKeepBoth={() => respond(inviteConflict.item, "accept", "keep_both")}
            onDecline={() => respond(inviteConflict.item, "decline")}
            onClose={() => setInviteConflict(null)}
          />
        )}
      </>
    );
  }
}
