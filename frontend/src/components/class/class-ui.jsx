import { COURSE_COLORS, T } from "@/components/shared/tokens";
import { Tag } from "@/components/week/week-ui";
import { itemTag } from "./course-summary";

// One Bauhaus composition per course colour: an ink shape and a paper shape
// on the course's colour. The first six are from the design; the last two
// follow the same rules for the marigold and pink course colours.
const INK = T.ink;
const PAPER = T.sand;
const COMPOSITIONS = {
  "#9AA8FF": <><circle cx="30" cy="72" r="34" fill={INK} /><rect x="52" y="10" width="38" height="38" rx="9" fill={PAPER} /></>,
  "#FF9F86": <><circle cx="64" cy="38" r="30" fill={PAPER} /><rect x="10" y="56" width="34" height="34" rx="8" fill={INK} /></>,
  "#FFCB57": <><rect x="10" y="10" width="44" height="44" rx="10" fill={INK} /><path d="M46 92A46 46 0 0 1 92 46V92Z" fill={PAPER} /></>,
  "#86D9BD": <><circle cx="38" cy="42" r="27" fill={INK} /><circle cx="64" cy="60" r="27" fill={PAPER} /></>,
  "#C6B4FF": <><path d="M0 100V38A62 62 0 0 1 62 100Z" fill={INK} /><circle cx="74" cy="26" r="16" fill={PAPER} /></>,
  "#93CEF2": <><rect x="12" y="12" width="54" height="54" rx="12" fill={PAPER} /><circle cx="72" cy="72" r="19" fill={INK} /></>,
  "#C8E085": <><path d="M8 58A42 42 0 0 1 92 58Z" fill={INK} /><rect x="28" y="66" width="44" height="22" rx="11" fill={PAPER} /></>,
  "#FFA6CC": <><rect x="14" y="40" width="72" height="24" rx="12" fill={INK} /><circle cx="50" cy="22" r="14" fill={PAPER} /><circle cx="50" cy="82" r="14" fill={PAPER} /></>,
};

export function CourseTile({ color = COURSE_COLORS[0].bg, size = 104, radius = 18, className = "" }) {
  const art = COMPOSITIONS[color] || COMPOSITIONS[COURSE_COLORS[0].bg];
  return (
    <div
      aria-hidden="true"
      className={`relative shrink-0 overflow-hidden ${className}`}
      style={{ width: size, height: size, borderRadius: radius, background: color }}
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full block">
        {art}
      </svg>
    </div>
  );
}

// Calendar stub: month band (red for exams), day, weekday. "TBD" when the
// date isn't announced.
export function DateStub({ item }) {
  if (!item.date) {
    return (
      <div aria-hidden="true" className="w-14 h-16 shrink-0 box-border rounded-xl border-[1.5px] border-dashed border-ink-60 flex items-center justify-center font-mono text-xs text-ink-60">
        TBD
      </div>
    );
  }
  const d = item.date;
  return (
    <div aria-hidden="true" className="w-14 shrink-0 rounded-xl overflow-hidden bg-white border border-ink-15 text-center">
      <div className={`font-mono text-[10px] tracking-[0.08em] py-[3px] text-sand ${item.kind === "exam" ? "bg-exam" : "bg-ink"}`}>
        {d.toLocaleDateString(undefined, { month: "short" }).toUpperCase()}
      </div>
      <div className="text-[22px] font-bold leading-[1.1] pt-0.5">{d.getDate()}</div>
      <div className="font-mono text-[9px] text-ink-60 pb-1">{d.toLocaleDateString(undefined, { weekday: "short" }).toUpperCase()}</div>
    </div>
  );
}

const hm = (mins) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

// One exam/deadline row with its date stub. `withCode` prefixes the course
// code (the all-classes list). `onAddDate` shows "Add date" on TBA rows.
export function ItemRow({ item, today, withCode = false, onAddDate, size = "md" }) {
  const tag = itemTag(item, today);
  const title = withCode ? `${item.code} · ${item.title}` : item.title;
  const sub = !item.date
    ? "Not announced yet"
    : item.kind === "deadline"
      ? item.mins != null ? `Due ${hm(item.mins)}` : "Due"
      : item.mins != null ? hm(item.mins) : "Exam day";
  const date = item.date
    ? item.date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
    : "date not announced";
  return (
    <div className="flex items-center gap-3.5">
      <DateStub item={item} />
      <div className="flex-1 min-w-0 flex flex-col">
        <span className={`font-semibold ${size === "lg" ? "text-[17px]" : "text-base"}`}>
          {title}
          <span className="sr-only">, {item.kind === "exam" ? "exam" : "due"} {date}</span>
        </span>
        <span className={`text-ink-60 ${size === "lg" ? "text-sm" : "text-[13px]"}`}>{sub}{item.estimate ? " · estimated date" : ""}</span>
        {item.details && <span className="text-[13px] text-ink-60 line-clamp-2 mt-0.5">{item.details}</span>}
        {/* lms_url is set server-side only; the https check is belt and braces
            before it becomes an href. */}
        {item.lmsUrl && /^https:\/\//.test(item.lmsUrl) && (
          <a href={item.lmsUrl} target="_blank" rel="noopener noreferrer" className="self-start mt-0.5 text-[13px] font-semibold text-cobalt hover:text-ink">
            Open in MyLS
          </a>
        )}
      </div>
      {!item.date && onAddDate ? (
        <button
          type="button"
          onClick={onAddDate}
          className="min-h-[40px] px-3.5 rounded-full border border-ink-15 bg-white text-sm font-semibold text-cobalt hover:bg-paper shrink-0"
        >
          Add date
        </button>
      ) : tag ? (
        <Tag tone={tag.tone} className="shrink-0">{tag.text}</Tag>
      ) : null}
    </div>
  );
}
