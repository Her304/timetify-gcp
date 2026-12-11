import { Icon, Marker } from "@/components/shared/brand";
import { NavIcon } from "@/components/application/app-navigation/nav-icons";
import { T } from "@/components/shared/tokens";
import { countLabel, dayMarkers, itemsOn } from "./schedule-model";
import { duration, hhmm, isoDate, sameDay, weekdayLong, weekdayShort } from "./dates";
import { SectionHead, Tag } from "./week-ui";

export const MarkerRow = ({ markers, size = 7 }) => (
  <span className="flex gap-[3px] h-2 items-center" aria-hidden="true">
    {markers.map((m) => <Marker key={m.key} kind={m.kind} color={m.color} size={size} />)}
  </span>
);

// Seven days with markers; the selected day is a cobalt disc.
export function WeekStrip({ days, index, now, selected, onSelect }) {
  return (
    <div className="grid grid-cols-7 px-2.5" role="group" aria-label="Days this week">
      {days.map((d) => {
        const isSel = sameDay(d, selected);
        const isToday = sameDay(d, now);
        return (
          <button
            key={isoDate(d)}
            type="button"
            onClick={() => onSelect(d)}
            aria-pressed={isSel}
            aria-label={`${weekdayLong(d)} ${d.getDate()}${isToday ? ", today" : ""}`}
            className="flex flex-col items-center gap-1 min-h-[44px]"
          >
            <span className={`font-mono text-[10px] uppercase tracking-[0.06em] ${isToday ? "text-ink font-semibold" : "text-ink-60"}`}>
              {isToday ? "Today" : weekdayShort(d).slice(0, 1)}
            </span>
            <span
              className={`w-[42px] h-[42px] inline-flex items-center justify-center text-lg ${
                isSel ? "rounded-full bg-cobalt text-white font-bold shadow-[0_0_0_4px_#fff,0_6px_14px_rgba(30,72,184,0.30)]" : "font-medium text-ink"
              }`}
            >
              {d.getDate()}
            </span>
            <MarkerRow markers={dayMarkers(index, d, { max: 3 })} />
          </button>
        );
      })}
    </div>
  );
}

// "Next class / in 1 h 40 min / PSYC 110 · 13:00 · Room A4".
export function NextClassHero({ next, label, size = "lg", className = "" }) {
  if (!next) {
    return (
      <div className={`flex flex-col gap-1 ${className}`}>
        <span className="text-base font-medium">Next class</span>
        <span className={`t-display leading-none ${size === "lg" ? "text-[40px]" : "text-[34px]"}`}>Nothing coming up</span>
        <span className="text-[15px] text-ink-60 mt-1.5">Add a course to see your week here.</span>
      </div>
    );
  }
  const { item } = next;
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <span className="text-base font-medium">Next class</span>
      <span className={`t-display leading-none ${size === "lg" ? "text-[46px]" : "text-[40px]"}`}>{label}</span>
      <span className="text-[15px] mt-1.5">
        {[item.title, hhmm(item.start), item.location && `Room ${item.location}`].filter(Boolean).join(" · ")}
      </span>
    </div>
  );
}

const pillHeight = (it) => {
  if (it.start == null || it.end == null) return 44;
  return Math.round(Math.min(96, 44 + Math.max(0, it.end - it.start - 60) * 0.47));
};

function PillIcon({ item }) {
  if (item.kind === "exam") return <Marker kind="exam" color="#fff" size={14} />;
  if (item.kind === "deadline") return <Marker kind="deadline" color="#fff" size={14} />;
  return <NavIcon name={item.kind === "class" ? "classes" : "week"} size={20} />;
}

function rowCopy(item) {
  const range = item.end != null ? `${hhmm(item.start)}–${hhmm(item.end)} (${duration(item.end - item.start)})` : null;
  switch (item.kind) {
    case "class":
      return {
        meta: range,
        title: item.mine ? item.title : `${item.friends.join(", ")} · ${item.title}`,
        sub: item.location ? `Room ${item.location}` : item.name,
      };
    case "event":
      return {
        meta: range,
        title: item.invite ? `Invite · ${item.title}` : item.title,
        sub: [item.from && `From ${item.from}`, item.location].filter(Boolean).join(" · "),
      };
    case "exam":
      return { meta: item.start != null ? range : "Exam day", title: `${item.code} · ${item.title}`, sub: item.estimate ? "Estimated date" : null };
    default:
      return { meta: item.start != null ? `Due ${hhmm(item.start)}` : "Due", title: `${item.code} · ${item.title}`, sub: item.estimate ? "Estimated date" : null };
  }
}

// Same stripes as the week grid: "not a normal block".
const STRIPES = "repeating-linear-gradient(135deg,#FBF9F4 0 6px,#F4EFE4 6px 12px)";

function pillLook(item) {
  if (item.kind === "class") {
    if (item.skipped) return { background: STRIPES, border: `1.5px dashed ${item.color}`, color: T.ink60 };
    // A class only friends take: white with a coral outline, as in the week grid.
    if (!item.mine) return { background: "#fff", border: `1.5px solid ${T.friend}`, color: T.ink };
    return { background: item.color, color: T.ink };
  }
  // A friend's private event: striped, never in my event colour (as in WeekGrid).
  if (item.kind === "event" && item.redacted) return { background: STRIPES, border: `1.5px dashed ${T.ink15}`, color: T.ink60 };
  if (item.kind === "event" && item.invite) return { background: T.paper, border: `2px dashed ${T.marigold}`, color: T.ink };
  return { background: item.color, color: "#fff" };
}

function AgendaRow({ item, past, onOpen }) {
  const copy = rowCopy(item);
  const Wrapper = onOpen ? "button" : "div";
  return (
    <Wrapper
      type={onOpen ? "button" : undefined}
      onClick={onOpen}
      className={`relative w-full text-left grid grid-cols-[46px_44px_minmax(0,1fr)_auto] gap-x-3 items-start ${past ? "opacity-[0.55]" : ""}`}
    >
      <span className="font-mono text-xs text-ink-60 pt-1">{item.start != null ? hhmm(item.start) : "—"}</span>
      <span
        className="w-11 rounded-[22px] flex items-start justify-center pt-[11px] box-border"
        style={{ height: pillHeight(item), ...pillLook(item) }}
        aria-hidden="true"
      >
        <PillIcon item={item} />
      </span>
      <span className="flex flex-col gap-px pt-0.5 min-w-0">
        {copy.meta && <span className="font-mono text-[11px] text-ink-60">{copy.meta}</span>}
        <span className={`text-base font-semibold text-ink ${item.skipped ? "line-through" : ""}`}>{copy.title}</span>
        {copy.sub && <span className="text-[13px] text-ink-60 truncate">{copy.sub}</span>}
      </span>
      <span className="pt-1.5">
        {item.skipped ? (
          <Tag>Skipped</Tag>
        ) : past ? (
          <span aria-label="Finished" className="w-6 h-6 rounded-full bg-ink text-sand inline-flex items-center justify-center">
            <Icon name="check" size={14} stroke={2} />
          </span>
        ) : item.kind === "event" && !item.invite && item.going > 1 ? (
          <Tag tone="going">Going · {item.going}</Tag>
        ) : item.kind === "exam" ? (
          <Tag tone="exam">Exam</Tag>
        ) : item.kind === "deadline" ? (
          <Tag tone="due">Due</Tag>
        ) : null}
      </span>
    </Wrapper>
  );
}

// "11:20 ● Next class in 1 h 40 min" — today's now-line in the agenda.
const NowRow = ({ now, nextLabel }) => (
  <div className="relative grid grid-cols-[46px_44px_minmax(0,1fr)] gap-x-3 items-center min-h-[28px]">
    <span className="font-mono text-xs font-semibold text-ink">{hhmm(now.getHours() * 60 + now.getMinutes())}</span>
    <span className="justify-self-center w-3 h-3 rounded-full bg-ink shadow-[0_0_0_4px_#FFFBF3]" aria-hidden="true" />
    <span className="flex items-center gap-1.5 text-[13px] text-ink-60">
      <Icon name="info" size={15} />
      {nextLabel ? <>Next class <span className="text-ink font-semibold">{nextLabel}</span></> : "Nothing else today"}
    </span>
  </div>
);

// Timeline for one day with a dashed spine through the pills.
export function DayAgenda({ index, date, now, nextLabel, onOpenItem, className = "" }) {
  // Friends' classes too: the "Showing" filter already decided whose they are.
  const items = itemsOn(index, date, { friends: true });
  const isToday = sameDay(date, now);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const isPast = (it) => {
    if (date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) return true;
    if (!isToday) return false;
    return (it.end ?? it.start ?? 0) <= nowMins && it.start != null;
  };
  const nowAt = isToday ? items.findIndex((it) => (it.start ?? -1) > nowMins) : -2;

  const rows = [];
  items.forEach((it, i) => {
    if (i === nowAt) rows.push(<NowRow key="now" now={now} nextLabel={nextLabel} />);
    rows.push(<AgendaRow key={it.key} item={it} past={isPast(it)} onOpen={onOpenItem && !it.redacted ? () => onOpenItem(it) : undefined} />);
  });
  if (isToday && nowAt === -1 && items.length) rows.push(<NowRow key="now" now={now} nextLabel={nextLabel} />);

  return (
    <section className={className} aria-label={`${weekdayLong(date)} agenda`}>
      <SectionHead
        title={`${weekdayLong(date)} · ${date.getDate()} ${date.toLocaleDateString(undefined, { month: "short" })}`}
        aside={countLabel(items)}
        className="pb-3"
      />
      {items.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">Nothing planned. Enjoy the free day.</p>
      ) : (
        <div className="relative flex flex-col gap-2.5">
          <div aria-hidden="true" className="absolute left-[79px] top-5 bottom-0 border-l-2 border-dashed border-[#D6CCBA]" />
          {rows}
        </div>
      )}
    </section>
  );
}
