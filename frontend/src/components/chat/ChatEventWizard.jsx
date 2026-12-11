import { useState, useEffect } from "react";
import { Icon, Lens } from "@/components/shared/brand";
import { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const formatDisplayDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

// ISO datetime → local "HH:MM" (also a <input type="time"> value).
const isoToTimeInput = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const fmtSlotDuration = (mins) => {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

const PANEL = "absolute bottom-full left-0 right-0 mb-2 mx-3 rounded-3xl overflow-hidden shadow-float border border-ink-15 bg-white z-30";

// Slash command picker: shows when user types "/" in the chat input.
// Currently only has "event" but is extensible.
export function SlashCommandMenu({ onSelect }) {
  return (
    <div className={PANEL} role="menu" aria-label="Commands">
      <div className="px-4 pt-3 pb-1 font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">Commands</div>
      <button
        type="button"
        role="menuitem"
        onClick={() => onSelect("event")}
        className="w-full min-h-[56px] flex items-center gap-3 px-4 py-2.5 hover:bg-paper transition-colors text-left"
      >
        <span className="w-9 h-9 rounded-xl bg-cobalt text-white inline-flex items-center justify-center shrink-0" aria-hidden="true">
          <Icon name="calendar" size={18} stroke={2} />
        </span>
        <span className="flex flex-col">
          <span className="text-[15px] font-semibold">Event</span>
          <span className="text-[13px] text-ink-60">Plan something with everyone here</span>
        </span>
      </button>
    </div>
  );
}

// Multi-step event creation wizard rendered above the chat input.
export function ChatEventWizard({ roomId, memberIds = [], onClose, onCreated }) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [date, setDate] = useState(todayIso());
  const [startTime, setStartTime] = useState("18:00");
  const [endTime, setEndTime] = useState("20:00");
  const [location, setLocation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Shared free slots for the chosen day (fetched on entering step 2).
  const [gaps, setGaps] = useState([]);
  const [gapsLoading, setGapsLoading] = useState(false);
  const [gapsErr, setGapsErr] = useState(false);
  const [selectedGap, setSelectedGap] = useState(null); // index into gaps

  const step1Valid = name.trim().length > 0 && !!date;

  const goNext = () => {
    if (step === 1 && !step1Valid) {
      setError("Give it a name and a date.");
      return;
    }
    setError(null);
    setStep(2);
  };

  // Load the shared free time for everyone in this chat on the selected day.
  useEffect(() => {
    if (step !== 2) return;
    let cancelled = false;
    (async () => {
      setGapsLoading(true);
      setGapsErr(false);
      setGaps([]);
      setSelectedGap(null);
      try {
        const res = await authenticatedFetch(
          `${import.meta.env.VITE_API_URL}/api/availability/shared-gaps/`,
          {
            method: "POST",
            body: JSON.stringify({ user_ids: memberIds, date, min_duration_minutes: 30 }),
          }
        );
        if (!res.ok) throw new Error("failed");
        const data = await res.json();
        if (!cancelled) setGaps(data.gaps || []);
      } catch {
        if (!cancelled) setGapsErr(true);
      } finally {
        if (!cancelled) setGapsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [step, date, memberIds.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickGap = (gap, idx) => {
    setSelectedGap(idx);
    setStartTime(isoToTimeInput(gap.start));
    setEndTime(isoToTimeInput(gap.end));
    setError(null);
  };

  const submit = async () => {
    if (submitting) return;
    if (!startTime || !endTime || startTime >= endTime) {
      setError("Pick a start and an end time, with the end after the start.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/events/`,
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            date,
            start_time: startTime,
            end_time: endTime,
            location: location.trim(),
            is_repeating: false,
            repeat_days: "",
            visibility: "PRIVATE",
            create_chat: false,
            invite_user_ids: memberIds,
            source_chat_room_id: roomId,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "overlap") {
          setError("That clashes with a class or event. Try another time.");
        } else {
          setError(String(data.detail || data.end_time || "Couldn't create the event. Try again."));
        }
        setSubmitting(false);
        return;
      }
      onCreated?.(data);
    } catch {
      setError("Couldn't reach Timetify. Try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className={PANEL} role="dialog" aria-label="New event">
      <div className="flex items-center gap-2.5 px-4 py-3 border-b border-ink-15">
        <span className="flex-1 t-display text-lg">{step === 1 ? "New event" : "When and where"}</span>
        <span className="text-[13px] text-ink-60">Step {step} of 2</span>
        <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-60 hover:bg-ink-8">
          <Icon name="x" size={16} stroke={2} />
        </button>
      </div>

      <div className="px-4 py-3.5 flex flex-col gap-3 max-h-[60dvh] overflow-y-auto">
        {step === 1 && (
          <>
            <div>
              <FieldLabel htmlFor="cw-name">Name</FieldLabel>
              <input id="cw-name" autoFocus type="text" placeholder="Study session" value={name} onChange={(e) => setName(e.target.value.slice(0, 100))} className={fieldClass()} />
            </div>
            <div>
              <FieldLabel htmlFor="cw-date">Date</FieldLabel>
              <input id="cw-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass()} />
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="rounded-2xl px-3.5 py-2.5 bg-paper">
              <div className="text-[15px] font-semibold truncate">{name}</div>
              <div className="text-[13px] text-ink-60">{formatDisplayDate(date)} · <span className="font-mono">{startTime}–{endTime}</span></div>
            </div>

            {/* Shared free time for everyone in this chat that day */}
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold inline-flex items-center gap-1.5">
                {memberIds.length > 0 && <span className="w-5 h-5 rounded-full bg-marigold inline-flex items-center justify-center" aria-hidden="true"><Lens size={10} /></span>}
                {memberIds.length > 0 ? "Everyone's free" : "You're free"}
              </span>
              {gapsLoading ? (
                <div className="flex gap-1.5">
                  {[1, 2, 3].map((i) => <div key={i} className="h-10 w-28 rounded-full bg-ink-8 animate-pulse" />)}
                </div>
              ) : gapsErr ? (
                <p className="m-0 text-[13px] text-ink-60">Couldn't load free times. Pick a time below.</p>
              ) : gaps.length === 0 ? (
                <p className="m-0 text-[13px] text-ink-60">No time you're all free that day. Pick a time below.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {gaps.map((gap, idx) => {
                    const on = selectedGap === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={on}
                        onClick={() => pickGap(gap, idx)}
                        className={`min-h-[40px] px-3.5 rounded-full text-[13px] font-semibold transition-colors ${on ? "bg-marigold text-ink ring-2 ring-marigold-dark/40" : "bg-marigold-light text-ink hover:bg-marigold/60"}`}
                      >
                        <span className="font-mono">{isoToTimeInput(gap.start)}–{isoToTimeInput(gap.end)}</span>
                        <span className="text-marigold-dark"> · {fmtSlotDuration(gap.duration_minutes)}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <FieldLabel htmlFor="cw-from">Starts</FieldLabel>
                <input id="cw-from" type="time" value={startTime} onChange={(e) => { setStartTime(e.target.value); setSelectedGap(null); }} className={fieldClass("font-mono")} />
              </div>
              <div>
                <FieldLabel htmlFor="cw-to">Ends</FieldLabel>
                <input id="cw-to" type="time" value={endTime} onChange={(e) => { setEndTime(e.target.value); setSelectedGap(null); }} className={fieldClass("font-mono")} />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="cw-where">Where <span className="font-normal text-ink-60">(optional)</span></FieldLabel>
              <input id="cw-where" type="text" placeholder="Library, room 2" value={location} onChange={(e) => setLocation(e.target.value.slice(0, 200))} className={fieldClass()} />
            </div>
            <p className="m-0 text-[13px] text-ink-60">
              {memberIds.length > 0
                ? `Invites ${memberIds.length} ${memberIds.length === 1 ? "person" : "people"} from this chat.`
                : "No one else here to invite."}
            </p>
          </>
        )}

        {error && <p role="alert" className="m-0 text-[13px] text-exam">{error}</p>}

        <div className="flex gap-2 justify-end">
          {step === 2 && (
            <button type="button" onClick={() => { setError(null); setStep(1); }} className={btnClass("quiet")}>Back</button>
          )}
          {step === 1 ? (
            <button type="button" onClick={goNext} disabled={!step1Valid} className={btnClass("primary")}>Next</button>
          ) : (
            <button type="button" onClick={submit} disabled={submitting} className={btnClass("primary")}>
              {submitting ? "Creating…" : "Create event"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
