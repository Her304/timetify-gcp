import { Lens } from "@/components/shared/brand";
import { T } from "@/components/shared/tokens";
import { classesOn, deadlinesOn, eventsOn, examsOn } from "./schedule-model";
import { hhmm, isoDate, sameDay, weekdayShort } from "./dates";
import { Tag } from "./week-ui";

// Side-by-side lanes for overlapping items in one day column. Returns each
// item with `lane` and `lanes` (the width of its overlap group).
function layoutLanes(items) {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out = [];
  let group = [];
  let groupEnd = -1;
  const flush = () => {
    const laneEnds = [];
    group.forEach((it) => {
      let lane = laneEnds.findIndex((end) => end <= it.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(it.end); } else laneEnds[lane] = it.end;
      out.push({ ...it, lane });
    });
    const lanes = laneEnds.length;
    for (let i = out.length - group.length; i < out.length; i += 1) out[i].lanes = lanes;
    group = [];
  };
  sorted.forEach((it) => {
    if (group.length && it.start >= groupEnd) flush();
    group.push(it);
    groupEnd = Math.max(groupEnd, it.end);
  });
  if (group.length) flush();
  return out;
}

const STRIPES = "repeating-linear-gradient(135deg, #FBF9F4 0 6px, #F4EFE4 6px 12px)";

// Colours and copy for one block, by kind/state.
function blockLook(item) {
  if (item.kind === "class") {
    if (item.skipped) {
      return { bg: STRIPES, fg: T.ink60, border: `1.5px dashed ${item.color}`, strike: true, sub: "Skipped" };
    }
    // Friend-only: outlined, so it never reads as one of my course colours
    // (the course palette has a coral of its own).
    if (!item.mine) {
      return { bg: "#fff", fg: T.ink, border: `1.5px solid ${T.friend}`, sub: item.friends.join(", ") };
    }
    return { bg: item.color, fg: T.ink, border: `1px solid ${item.color}`, lens: item.shared };
  }
  if (item.kind === "exam") {
    return { bg: T.exam, fg: "#fff", border: `1px solid ${T.exam}`, title: `${item.title} · ${item.code}` };
  }
  // event
  if (item.redacted) return { bg: STRIPES, fg: T.ink60, border: `1.5px dashed ${T.ink15}` };
  if (item.invite) {
    return { bg: T.paper, fg: T.ink, border: `2px dashed ${T.marigold}`, title: `Invite · ${item.title}`, sub: item.from ? `From ${item.from}` : null };
  }
  return { bg: item.color, fg: "#fff", border: `1px solid ${item.color}` };
}

function GridBlock({ item, top, height, compact, onOpen }) {
  const look = blockLook(item);
  const title = look.title || item.title;
  const timeLine = compact
    ? hhmm(item.start)
    : [hhmm(item.start), look.sub || item.location].filter(Boolean).join(" · ");
  const width = 100 / item.lanes;
  const label = `${title}, ${hhmm(item.start)}–${hhmm(item.end)}${item.location ? `, ${item.location}` : ""}${item.skipped ? ", skipped" : ""}`;
  const Tagname = onOpen ? "button" : "div";
  return (
    <Tagname
      type={onOpen ? "button" : undefined}
      onClick={onOpen}
      aria-label={label}
      className={`absolute box-border overflow-hidden text-left ${compact ? "rounded-[7px] p-[3px]" : "rounded-xl px-2 py-1.5"} ${onOpen ? "cursor-pointer hover:brightness-[0.97]" : ""}`}
      style={{
        top,
        height,
        left: `calc(${item.lane * width}% + ${compact ? 0 : 2}px)`,
        width: `calc(${width}% - ${compact ? 1 : 4}px)`,
        background: look.bg,
        color: look.fg,
        border: look.border,
        zIndex: item.kind === "class" ? 1 : 2,
      }}
    >
      <p className={`m-0 font-semibold flex items-start gap-1 ${compact ? "text-[9.5px] leading-[1.15] [overflow-wrap:anywhere]" : "text-[13px] leading-[1.2]"}`}>
        {look.lens && <Lens size={compact ? 8 : 11} color={T.ink} style={{ marginTop: compact ? 1 : 2 }} />}
        {look.strike ? <s>{title}</s> : <span>{title}</span>}
      </p>
      {height >= (compact ? 30 : 40) && (
        <p className={`m-0 font-mono truncate ${compact ? "text-[8.5px] leading-[1.3]" : "text-[11px] leading-[1.35]"}`}>{timeLine}</p>
      )}
    </Tagname>
  );
}

/**
 * Seven-day time grid. compact = phone layout (narrow gutter, two-hour labels,
 * single-letter weekdays).
 */
export default function WeekGrid({ days, index, now, compact = false, onOpenClass, onOpenEvent, onOpenExam }) {
  const HOUR = compact ? 38 : 52;

  const columns = days.map((date) => {
    const timed = [
      ...classesOn(index, date, { friends: true }),
      ...eventsOn(index, date),
      ...examsOn(index, date).filter((x) => x.start != null),
    ].filter((it) => it.start != null && it.end != null && it.end > it.start);
    return { date, timed, due: deadlinesOn(index, date), untimedExams: examsOn(index, date).filter((x) => x.start == null) };
  });

  // Hour range clamps to the data, never narrower than 08:00–18:00.
  let minM = 8 * 60;
  let maxM = 18 * 60;
  columns.forEach((c) => c.timed.forEach((it) => { minM = Math.min(minM, it.start); maxM = Math.max(maxM, it.end); }));
  const startHour = Math.max(0, Math.floor(minM / 60));
  const endHour = Math.min(24, Math.ceil(maxM / 60));
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  const height = hours.length * HOUR;
  const y = (mins) => ((mins - startHour * 60) / 60) * HOUR;
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const gridCols = compact ? "26px repeat(7, minmax(0, 1fr))" : "52px repeat(7, minmax(0, 1fr))";
  const gap = compact ? "column-gap-[3px]" : "column-gap-[6px]";

  return (
    <div className={`flex flex-col ${compact ? "gap-1" : "gap-1.5"}`}>
      {/* Day headers */}
      <div className={`grid ${gap}`} style={{ gridTemplateColumns: gridCols }}>
        <span />
        {columns.map(({ date, due, untimedExams }) => {
          const today = sameDay(date, now);
          const name = compact ? weekdayShort(date).slice(0, 1) : weekdayShort(date);
          const dueNames = due.map((d) => `${d.code} ${d.title}`).join(", ");
          return (
            <div key={isoDate(date)} className="flex flex-col items-center gap-[3px] min-w-0">
              <span className={`font-mono uppercase ${compact ? "text-[10px]" : "text-[11px]"} ${today ? "text-ink" : "text-ink-60"}`}>
                {today && !compact ? "Today" : name}
              </span>
              <span
                className={`inline-flex items-center justify-center ${compact ? "h-[30px] text-[15px]" : "h-[38px] text-[17px]"} ${
                  today ? `${compact ? "w-[30px]" : "w-[38px]"} rounded-full bg-cobalt text-white font-bold` : "font-medium"
                }`}
              >
                {date.getDate()}
              </span>
              {!compact && (
                <span className="h-[18px] flex gap-1">
                  {due.length > 0 && <Tag tone="due" className="!text-[10px]">Due<span className="sr-only">: {dueNames}</span></Tag>}
                  {untimedExams.length > 0 && <Tag tone="exam" className="!text-[10px]">Exam</Tag>}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Phone: the Due row sits on its own line under the dates. */}
      {compact && (
        <div className={`grid ${gap} min-h-[18px]`} style={{ gridTemplateColumns: gridCols }}>
          <span />
          {columns.map(({ date, due, untimedExams }) => (
            <div key={isoDate(date)} className="flex justify-center">
              {/* One tag fits a phone column; an exam outranks a deadline. */}
              {untimedExams.length > 0 ? (
                <Tag tone="exam" className="!text-[9px]">Exam<span className="sr-only">{due.length ? `, and ${due.length} due` : ""}</span></Tag>
              ) : due.length > 0 ? (
                <Tag tone="due" className="!text-[9px]">Due<span className="sr-only">: {due.map((d) => `${d.code} ${d.title}`).join(", ")}</span></Tag>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Time grid */}
      <div className={`grid ${gap}`} style={{ gridTemplateColumns: gridCols, height }}>
        <div className="relative" aria-hidden="true">
          {hours.map((h, i) =>
            compact && h % 2 !== 0 ? null : (
              <span
                key={h}
                className={`absolute font-mono text-ink-60 ${compact ? "left-0 text-[10px]" : "right-2 text-[11px]"}`}
                style={{ top: i * HOUR - (compact ? 6 : 7) }}
              >
                {compact ? String(h).padStart(2, "0") : `${String(h).padStart(2, "0")}:00`}
              </span>
            )
          )}
        </div>
        {columns.map(({ date, timed }) => {
          const today = sameDay(date, now);
          return (
            <div
              key={isoDate(date)}
              className={`relative ${compact ? "rounded-lg" : "rounded-[10px]"}`}
              style={{
                background: `repeating-linear-gradient(to bottom, ${T.ink15} 0 1px, transparent 1px ${HOUR}px)`,
                backgroundColor: today ? "#E4E9F7" : undefined,
              }}
            >
              {layoutLanes(timed).map((it) => {
                const top = y(it.start);
                const h = Math.max(compact ? 20 : 28, y(it.end) - top - 2);
                const open =
                  it.kind === "class" ? (onOpenClass ? () => onOpenClass(it) : undefined)
                  : it.kind === "exam" ? (onOpenExam ? () => onOpenExam(it) : undefined)
                  : it.redacted ? undefined
                  : onOpenEvent ? () => onOpenEvent(it) : undefined;
                return <GridBlock key={it.key} item={it} top={top} height={h} compact={compact} onOpen={open} />;
              })}
              {today && nowMins >= startHour * 60 && nowMins <= endHour * 60 && (
                <>
                  <div aria-hidden="true" className="absolute left-0 right-0 h-0.5 bg-ink z-[3] pointer-events-none" style={{ top: y(nowMins) }} />
                  <div aria-hidden="true" className="absolute -left-1 w-2 h-2 rounded-full bg-ink z-[3] pointer-events-none" style={{ top: y(nowMins) - 3 }} />
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
