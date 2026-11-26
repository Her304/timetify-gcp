import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";

const DAY = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };
const hm = (t) => String(t || "").slice(0, 5);

// Which class a snap is for, when it isn't obvious from the time of day.
export default function CoursePickerModal({ myCourses, personalSchedule, onPick, onClose }) {
  return (
    <Sheet title="Which class is this snap for?" onClose={onClose} size="sm" zIndex={40}>
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {myCourses.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onPick(c)}
              className="w-full min-h-[60px] bg-white shadow-float rounded-2xl px-4 py-3 text-left hover:bg-paper transition-colors flex flex-col"
            >
              <span className="text-[15px] font-semibold">{c.course}</span>
              <span className="text-[13px] text-ink-60">
                {personalSchedule.length === 0 && c.day ? `${DAY[String(c.day).toUpperCase().slice(0, 3)] || c.day} · ` : ""}
                <span className="font-mono">{hm(c.start_time)}–{hm(c.end_time)}</span>
                {c.location ? ` · ${c.location}` : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClose} className={btnClass("quiet", "w-full mt-4")}>Cancel</button>
    </Sheet>
  );
}
