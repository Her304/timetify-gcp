import { useEffect, useId, useRef } from "react";
import { Icon } from "./brand";
import { btnClass } from "./ui";

// Sheets open right now, innermost last.
const openSheets = [];

// The one pop-up shell: a bottom sheet on phones, a centred card from `sm`
// up. Escape and the backdrop close it; focus moves into it on open and back
// to whatever had it on close. `title` is the visible heading (also the
// dialog's name); pass `label` instead when the heading is custom markup.
//
//   <Sheet title="Class details" onClose={…}>…</Sheet>
export default function Sheet({
  title,
  label,
  eyebrow,
  onClose,
  children,
  footer,
  size = "md", // sm 420 | md 560 | lg 760
  className = "",
  bodyClassName = "",
  header,
  zIndex = 50,
}) {
  const ref = useRef(null);
  const headingId = useId();

  useEffect(() => {
    const me = {};
    openSheets.push(me);
    const prev = document.activeElement;
    // Focus the panel itself (not the first input) so a sheet doesn't pop the
    // phone keyboard open on arrival.
    ref.current?.focus({ preventScroll: true });
    const onKey = (e) => {
      // Only the top sheet answers Escape (a clash sheet over event details).
      if (e.key === "Escape" && openSheets[openSheets.length - 1] === me) {
        e.stopPropagation();
        onClose?.();
      }
    };
    document.addEventListener("keydown", onKey);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    return () => {
      openSheets.splice(openSheets.indexOf(me), 1);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (prev && typeof prev.focus === "function") prev.focus({ preventScroll: true });
    };
    // onClose is usually an inline arrow; re-running on each render would
    // steal focus back to the panel while typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const width = size === "sm" ? "sm:max-w-[420px]" : size === "lg" ? "sm:max-w-[760px]" : "sm:max-w-[560px]";

  return (
    <div
      className="fixed inset-0 flex items-end sm:items-center justify-center sm:p-4 bg-ink/45"
      style={{ zIndex }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? headingId : undefined}
        aria-label={title ? undefined : label}
        tabIndex={-1}
        className={`relative w-full ${width} max-h-[92dvh] sm:max-h-[88vh] flex flex-col bg-cream text-ink rounded-t-[28px] sm:rounded-[28px] shadow-float outline-none overflow-hidden ${className}`}
      >
        {header ?? (
          <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-3">
            <div className="min-w-0 flex flex-col gap-0.5">
              {eyebrow && <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">{eyebrow}</span>}
              {title && <h2 id={headingId} className="t-display m-0 text-2xl leading-tight">{title}</h2>}
            </div>
            <CloseButton onClick={onClose} />
          </div>
        )}
        <div className={`flex-1 min-h-0 overflow-y-auto px-5 sm:px-6 pb-6 ${bodyClassName}`}>{children}</div>
        {footer && <div className="px-5 sm:px-6 py-4 border-t border-ink-15 bg-cream">{footer}</div>}
      </div>
    </div>
  );
}

export const CloseButton = ({ onClick, className = "" }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Close"
    className={`w-11 h-11 -mr-1.5 rounded-full bg-white text-ink shadow-float inline-flex items-center justify-center shrink-0 hover:bg-paper ${className}`}
  >
    <Icon name="x" size={18} stroke={2} />
  </button>
);

export const Btn = ({ tone, className = "", type = "button", ...props }) => (
  <button type={type} className={btnClass(tone, className)} {...props} />
);

export const FieldLabel = ({ children, htmlFor, className = "" }) => (
  <label htmlFor={htmlFor} className={`block text-sm font-semibold text-ink mb-1.5 ${className}`}>{children}</label>
);
