import { useEffect, useState } from "react";
import { Lens } from "@/components/shared/brand";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

const fmtDay = (iso) => new Date(iso).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
const fmtTime = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};
const fmtDuration = (mins) => {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/**
 * Bottom-sheet that shows shared free gaps and lets the user send a study invite.
 *
 * Props:
 *   userIds      – array of friend user IDs to find shared gaps with
 *   roomId       – chat room to send the invite into
 *   onClose      – dismiss handler
 *   onInviteSent – called with the new Message object after sending
 */
export default function FindTimeSheet({ userIds = [], roomId, onClose, onInviteSent }) {
  const [gaps, setGaps]       = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr]         = useState(null);
  const [sending, setSending] = useState(null); // gap index being sent

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const res = await authenticatedFetch(
          `${import.meta.env.VITE_API_URL}/api/availability/shared-gaps/`,
          {
            method: "POST",
            body: JSON.stringify({ user_ids: userIds, days_ahead: 7, min_duration_minutes: 30 }),
          }
        );
        if (!res.ok) throw new Error("failed");
        const data = await res.json();
        if (!cancelled) setGaps(data.gaps || []);
      } catch {
        if (!cancelled) setErr("Couldn't load your free times. Try again.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [userIds.join(","), roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const sendInvite = async (gap, idx) => {
    if (sending !== null) return;
    setSending(idx);
    try {
      const body = {
        room_id:             roomId,
        proposed_start:      gap.start,
        proposed_end:        gap.end,
        suggested_course_id: gap.suggested_course?.id || null,
      };
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/study-invites/`,
        { method: "POST", body: JSON.stringify(body) }
      );
      if (!res.ok) throw new Error("failed");
      const msg = await res.json();
      onInviteSent?.(msg);
      onClose();
    } catch {
      setErr("Couldn't send the invite. Try again.");
      setSending(null);
    }
  };

  // Group gaps by day
  const byDay = gaps.reduce((acc, gap, idx) => {
    const day = fmtDay(gap.start);
    if (!acc[day]) acc[day] = [];
    acc[day].push({ ...gap, _idx: idx });
    return acc;
  }, {});

  return (
    <Sheet title="Find a time" eyebrow="Next 7 days · 30 minutes or more" onClose={onClose}>
      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-16 rounded-2xl bg-ink-8 animate-pulse" />)}
        </div>
      ) : err ? (
        <p role="alert" className="m-0 text-[15px] text-ink-60 text-center py-8">{err}</p>
      ) : gaps.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60 text-center py-10">You're not both free for 30 minutes in the next week.</p>
      ) : (
        <div className="flex flex-col gap-5">
          {Object.entries(byDay).map(([day, dayGaps]) => (
            <section key={day} className="flex flex-col gap-2">
              <h3 className="m-0 font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">{day}</h3>
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {dayGaps.map((gap) => (
                  <li key={gap._idx} className="flex items-center gap-3 p-3 rounded-2xl bg-marigold-light">
                    <span className="w-8 h-8 rounded-full bg-marigold inline-flex items-center justify-center shrink-0" aria-hidden="true"><Lens size={14} /></span>
                    <span className="flex-1 min-w-0 flex flex-col">
                      <span className="text-[15px] font-semibold font-mono">{fmtTime(gap.start)}–{fmtTime(gap.end)}</span>
                      <span className="text-[13px] text-marigold-dark">
                        {fmtDuration(gap.duration_minutes)} free together{gap.suggested_course ? ` · ${gap.suggested_course.course_id}` : ""}
                      </span>
                    </span>
                    <button
                      type="button"
                      disabled={sending !== null}
                      onClick={() => sendInvite(gap, gap._idx)}
                      className={btnClass("primary", "!px-4 shrink-0")}
                    >
                      {sending === gap._idx ? "Sending…" : "Invite"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </Sheet>
  );
}
