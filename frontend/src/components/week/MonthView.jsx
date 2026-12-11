import { Marker } from "@/components/shared/brand";
import { T } from "@/components/shared/tokens";
import { countLabel, dayMarkers, itemsOn } from "./schedule-model";
import { hhmm, isoDate, monthGridDays, monthYear, sameDay, weekdayLong } from "./dates";
import { MarkerRow } from "./DayView";
import { Legend, SectionHead } from "./week-ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A friend's private event: a dashed, striped square like the week grid's
// block, so it never shows in my event colour.
const REDACTED_MARKER = {
  color: "repeating-linear-gradient(135deg,#FBF9F4 0 3px,#F4EFE4 3px 6px)",
  style: { boxSizing: "border-box", border: `1.5px dashed ${T.ink60}` },
};

function MonthRow({ item, onOpen }) {
  const markerKind = item.kind === "event" && item.invite ? "invite" : item.kind;
  const title =
    item.kind === "class" ? (item.mine ? item.title : `${item.friends.join(", ")} · ${item.title}`)
    : item.kind === "exam" || item.kind === "deadline" ? `${item.code} · ${item.title}`
    : item.invite ? `Invite · ${item.title}` : item.title;
  const aside =
    item.kind === "event"
      ? [item.location, !item.invite && item.going > 1 ? `${item.going} going` : null].filter(Boolean).join(" · ")
      : item.kind === "class" ? (item.location ? `Room ${item.location}` : "")
      : item.kind === "deadline" ? "Due" : "Exam";
  const Wrapper = onOpen ? "button" : "div";
  return (
    <Wrapper
      type={onOpen ? "button" : undefined}
      onClick={onOpen}
      className="w-full text-left flex items-center gap-3 min-h-[46px] border-t border-ink-15"
    >
      <span className="font-mono text-xs text-ink-60 w-10 shrink-0">{item.start != null ? hhmm(item.start) : "—"}</span>
      {item.redacted ? (
        <Marker kind="event" size={12} {...REDACTED_MARKER} />
      ) : (
        <Marker kind={markerKind} color={item.kind === "class" || item.kind === "event" ? item.color : undefined} size={12} />
      )}
      <span className={`flex-1 min-w-0 text-[15px] font-semibold truncate ${item.skipped ? "line-through text-ink-60" : ""}`}>{title}</span>
      {aside && <span className="text-[13px] text-ink-60 truncate max-w-[45%]">{aside}</span>}
    </Wrapper>
  );
}

export default function MonthView({ anchor, selected, index, now, onSelect, onOpenItem, title }) {
  const days = monthGridDays(anchor);
  const items = itemsOn(index, selected, { friends: true });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-0.5">
        <div className="grid grid-cols-7 text-center font-mono text-[10px] tracking-[0.06em] uppercase text-ink-60 pb-1" aria-hidden="true">
          {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
        </div>
        <div role="group" aria-label={title || monthYear(anchor)} className="grid grid-cols-7 gap-y-0.5">
          {days.map((d) => {
            const inMonth = d.getMonth() === anchor.getMonth();
            const isToday = sameDay(d, now);
            const isSel = sameDay(d, selected);
            return (
              <button
                key={isoDate(d)}
                type="button"
                aria-pressed={isSel}
                aria-label={`${weekdayLong(d)} ${d.getDate()} ${d.toLocaleDateString(undefined, { month: "long" })}${isToday ? ", today" : ""}`}
                onClick={() => onSelect(d)}
                className={`h-[50px] rounded-[10px] flex flex-col items-center gap-[3px] pt-[3px] ${inMonth ? "" : "bg-[#EEE8DC]"} ${
                  isSel && !isToday ? "ring-2 ring-inset ring-ink" : ""
                }`}
              >
                <span
                  className={`h-[30px] inline-flex items-center justify-center text-[15px] ${
                    isToday ? "w-[30px] rounded-full bg-cobalt text-white font-bold shadow-[0_0_0_3px_#fff]"
                    : inMonth ? "font-medium text-ink" : "text-ink-60"
                  }`}
                >
                  {d.getDate()}
                </span>
                <MarkerRow markers={dayMarkers(index, d, { classes: false, max: 3 })} />
              </button>
            );
          })}
        </div>
        <Legend kinds={["event", "exam", "deadline", "invite"]} className="pt-2.5 px-1 !text-xs" />
      </div>

      <section aria-label={`${weekdayLong(selected)} agenda`} className="flex flex-col">
        <SectionHead title={`${weekdayLong(selected)} ${selected.getDate()}`} aside={countLabel(items)} className="pb-1.5" />
        {items.length === 0 ? (
          <p className="m-0 py-3 border-t border-ink-15 text-[15px] text-ink-60">Nothing planned.</p>
        ) : (
          items.map((it) => (
            <MonthRow key={it.key} item={it} onOpen={onOpenItem && !it.redacted ? () => onOpenItem(it) : undefined} />
          ))
        )}
      </section>
    </div>
  );
}
