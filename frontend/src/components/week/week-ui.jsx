import { useEffect, useRef, useState } from "react";
import { Icon, Marker } from "@/components/shared/brand";
import { monthShort } from "./dates";

// 44px white "float" circle — prev/next, close, small actions.
export function RoundButton({ label, onClick, children, className = "" }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={`w-11 h-11 rounded-full bg-white text-ink shadow-float inline-flex items-center justify-center shrink-0 transition-colors hover:bg-paper ${className}`}
    >
      {children}
    </button>
  );
}

export const PrevNext = ({ unit, onPrev, onNext }) => (
  <div className="flex gap-2 shrink-0">
    <RoundButton label={`Previous ${unit}`} onClick={onPrev}><Icon name="chevL" size={20} stroke={2} /></RoundButton>
    <RoundButton label={`Next ${unit}`} onClick={onNext}><Icon name="chevR" size={20} stroke={2} /></RoundButton>
  </div>
);

// "Today" — jump back to the current day/week/month. `current` = already
// showing it (kept visible on desktop, but quiet).
export const TodayButton = ({ onClick, current = false }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={current ? "Today (showing now)" : "Go to today"}
    className={`h-11 px-4 rounded-full shadow-float inline-flex items-center text-[15px] font-semibold shrink-0 transition-colors ${
      current ? "bg-white/70 text-ink-60" : "bg-white text-ink hover:bg-paper"
    }`}
  >
    Today
  </button>
);

const VIEWS = [
  { key: "day", short: "D", long: "Day" },
  { key: "week", short: "W", long: "Week" },
  { key: "month", short: "M", long: "Month" },
];

// Day / Week / Month segmented control. The active segment spells its name
// and takes double width; the others collapse to a letter (with the full name
// as their accessible label).
export function ViewSwitch({ view, onChange, className = "", translucent = false }) {
  return (
    <div
      role="group"
      aria-label="Calendar view"
      className={`flex gap-0.5 p-[3px] rounded-full h-11 box-border ${translucent ? "bg-white/55" : "bg-chip"} ${className}`}
    >
      {VIEWS.map((v) => {
        const active = v.key === view;
        return (
          <button
            key={v.key}
            type="button"
            aria-pressed={active}
            aria-label={v.long}
            onClick={() => onChange(v.key)}
            className={`min-w-[38px] rounded-full inline-flex items-center justify-center text-[15px] transition-colors ${
              active ? "flex-[2_1_0] bg-white text-ink font-bold shadow-float" : "flex-1 text-ink-60 font-semibold hover:text-ink"
            }`}
          >
            {active ? v.long : v.short}
          </button>
        );
      })}
    </div>
  );
}

// "Nov 2026 ▾" — opens a small month grid to jump to any month.
export function MonthPicker({ date, onPick, onToday, className = "" }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(date.getFullYear());
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const label = `${monthShort(date)} ${date.getFullYear()}`;
  return (
    <div className={`relative shrink-0 ${className}`} ref={ref}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Change month, currently ${date.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`}
        onClick={() => { setYear(date.getFullYear()); setOpen((v) => !v); }}
        className="h-11 pl-4 pr-3 rounded-full bg-white text-ink shadow-float text-[15px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        {label}
        <Icon name="chevD" size={16} stroke={2.4} />
      </button>
      {open && (
        <div role="dialog" aria-label="Choose a month" className="absolute left-0 top-full mt-2 z-40 w-[280px] p-3 rounded-[22px] bg-white border border-[#EAE3D5] shadow-float">
          <div className="flex items-center justify-between mb-2">
            <RoundButton label="Previous year" onClick={() => setYear((y) => y - 1)}><Icon name="chevL" size={18} stroke={2} /></RoundButton>
            <span className="text-base font-semibold">{year}</span>
            <RoundButton label="Next year" onClick={() => setYear((y) => y + 1)}><Icon name="chevR" size={18} stroke={2} /></RoundButton>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, m) => {
              const d = new Date(year, m, 1);
              const current = year === date.getFullYear() && m === date.getMonth();
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => { onPick(d); setOpen(false); }}
                  className={`min-h-[44px] rounded-full text-[15px] font-semibold ${current ? "bg-cobalt text-white" : "hover:bg-chip"}`}
                >
                  {monthShort(d)}
                </button>
              );
            })}
          </div>
          {onToday && (
            <button
              type="button"
              onClick={() => { onToday(); setOpen(false); }}
              className="mt-2 w-full min-h-[44px] rounded-full border border-ink-15 text-[15px] font-semibold hover:bg-paper"
            >
              Today
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// Small pill tag. tone: due | exam | going | guess | neutral.
const TAG_TONES = {
  due: "bg-[#D3ECE7] text-[#0B5653]",
  going: "bg-[#D3ECE7] text-[#0B5653]",
  exam: "bg-exam-light text-exam-dark",
  guess: "bg-marigold-light text-marigold-dark",
  neutral: "bg-chip text-ink-60",
};
export const Tag = ({ tone = "neutral", children, className = "" }) => (
  <span className={`inline-flex items-center px-2 py-[3px] rounded-full text-[11px] font-semibold leading-[1.2] whitespace-nowrap ${TAG_TONES[tone]} ${className}`}>
    {children}
  </span>
);

// Legend under the week grid / month grid.
export function Legend({ kinds = ["class", "event", "exam", "deadline", "invite"], classColor, className = "" }) {
  const labels = { class: "Class", event: "Event", exam: "Exam", deadline: "Deadline", invite: "Invite" };
  return (
    <ul className={`flex flex-wrap gap-x-[18px] gap-y-2 m-0 p-0 list-none text-[13px] text-ink-60 ${className}`}>
      {kinds.map((k) => (
        <li key={k} className="inline-flex items-center gap-[7px]">
          <Marker kind={k} size={10} color={k === "class" ? classColor : undefined} />
          {labels[k]}
        </li>
      ))}
    </ul>
  );
}

// Section heading used across the screen: Fraunces 22px + an optional aside.
export const SectionHead = ({ title, aside, className = "" }) => (
  <div className={`flex items-baseline justify-between gap-3 ${className}`}>
    <h2 className="t-display m-0 text-[22px]">{title}</h2>
    {aside && <span className="text-[13px] text-ink-60">{aside}</span>}
  </div>
);
