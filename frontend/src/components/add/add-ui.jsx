import { useRef, useState } from "react";
import { Icon } from "@/components/shared/brand";
import { Tag } from "@/components/week/week-ui";

// Presentational pieces for the Add course page (add.jsx owns all state).

export const UploadIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 block">
    <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
  </svg>
);

export const FileIcon = ({ size = 22, className = "" }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`shrink-0 block ${className}`}>
    <path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4" />
  </svg>
);

export const InfoIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 block">
    <circle cx="12" cy="12" r="9" /><path d="M12 7.5v5.5M12 16.5v.5" />
  </svg>
);

// The big "Upload a syllabus" card. Clicking opens the file picker; the whole
// card is also a drop target. Picking a file starts reading straight away.
export function UploadCard({ onFile, disabled }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  return (
    <div
      onDragOver={(e) => { stop(e); if (!disabled) setDragging(true); }}
      onDragLeave={(e) => { stop(e); setDragging(false); }}
      onDrop={(e) => {
        stop(e);
        setDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !disabled) onFile(f);
      }}
      className={`rounded-[26px] transition-shadow ${dragging ? "ring-4 ring-cobalt/30" : ""}`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="w-full min-h-[76px] rounded-[26px] bg-white shadow-float flex items-center gap-3.5 px-[22px] py-3 text-left disabled:opacity-60"
      >
        <span className="w-11 h-11 rounded-full bg-cobalt text-white inline-flex items-center justify-center shrink-0">
          <UploadIcon />
        </span>
        <span className="flex flex-col">
          <span className="text-[19px] font-semibold text-ink">{dragging ? "Drop it here" : "Upload a syllabus"}</span>
          <span className="text-[13px] text-ink-60">PDF or DOCX · we read it, you check it</span>
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
    </div>
  );
}

// Outline pill used for the chips under the upload card.
export const ChipButton = ({ children, onClick, pressed }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={pressed}
    className={`min-h-[44px] px-4 rounded-full border text-[15px] font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
      pressed ? "bg-ink text-sand border-ink" : "border-[#D6CCBA] text-ink hover:bg-white"
    }`}
  >
    {children}
  </button>
);

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// Seven toggle pills for the days a class meets.
export function DayPicker({ selected, onToggle }) {
  return (
    <div role="group" aria-label="Days it meets" className="flex flex-wrap gap-2">
      {DAYS.map((d) => {
        const on = selected.includes(d);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-label={d}
            onClick={() => onToggle(d, !on)}
            className={`min-w-[52px] min-h-[44px] px-3 rounded-full text-[15px] font-semibold border transition-colors ${
              on ? "bg-cobalt text-white border-cobalt" : "bg-white text-ink border-ink-15 hover:border-ink-40"
            }`}
          >
            {d.slice(0, 3)}
          </button>
        );
      })}
    </div>
  );
}

// One checklist row on the review page. `children` holds the edit controls.
export function ReviewRow({ id, checked, onToggle, title, meta, note, tag, muted, children }) {
  return (
    <div className="py-2.5 border-b-[1.5px] border-dotted border-ink-15">
      <div className="flex items-center gap-3.5">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onToggle(e.target.checked)}
          className="w-[22px] h-[22px] m-0 shrink-0 accent-ink rounded"
        />
        <label htmlFor={id} className="flex-1 min-w-0 flex flex-col cursor-pointer">
          <span className={`text-base font-semibold ${muted || !checked ? "text-ink-60" : "text-ink"}`}>{title}</span>
          {meta && <span className="font-mono text-xs text-ink-60">{meta}</span>}
          {note && <span className="text-xs text-ink-60">{note}</span>}
        </label>
        {tag && <Tag tone={tag.tone}>{tag.text}</Tag>}
      </div>
      {children && <div className="pl-9 pt-2">{children}</div>}
    </div>
  );
}

// Round icon button used in the review header.
export const HeaderIconButton = ({ label, onClick, children, pressed }) => (
  <button
    type="button"
    aria-label={label}
    aria-pressed={pressed}
    onClick={onClick}
    className={`w-11 h-11 inline-flex items-center justify-center rounded-full ${pressed ? "bg-ink text-sand" : "text-ink hover:bg-paper"}`}
  >
    {children}
  </button>
);

export const CloseIcon = () => <Icon name="x" size={20} stroke={2} />;
