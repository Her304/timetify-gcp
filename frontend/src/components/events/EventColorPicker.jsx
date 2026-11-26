import { T, Icon } from "@/components/shared/brand";
import { EVENT_COLORS } from "@/components/shared/tokens";

// Six solid swatches; the chosen one's hint ("Clubs and societies") shows
// underneath. Exam red, due teal and shared marigold are never offered.
export default function EventColorPicker({ value, onChange, disabled = false }) {
  const current = EVENT_COLORS.find((c) => c.key === value) || EVENT_COLORS[0];
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Event colour" className="grid grid-cols-6 gap-2 max-w-[324px]">
        {EVENT_COLORS.map((c) => {
          const on = c.key === current.key;
          return (
            <button
              key={c.key}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${c.label} — ${c.hint}`}
              disabled={disabled}
              onClick={() => onChange(c.key)}
              className="w-full aspect-square max-w-[48px] rounded-xl inline-flex items-center justify-center text-white transition-transform disabled:opacity-60"
              style={{ background: c.bg, boxShadow: on ? `0 0 0 3px ${T.cream}, 0 0 0 5px ${c.bg}` : "none" }}
            >
              {on && <Icon name="check" size={20} stroke={2.6} />}
            </button>
          );
        })}
      </div>
      <p className="m-0 text-[13px] text-ink-60">
        <span className="font-semibold text-ink">{current.label}</span> · {current.hint}
      </p>
    </div>
  );
}
