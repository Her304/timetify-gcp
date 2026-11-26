import { useState } from "react";
import { Lens } from "@/components/shared/brand";
import { authenticatedFetch } from "@/utils/api";

const two = (n) => String(n).padStart(2, "0");
const fmtWhen = (startIso, endIso) => {
  if (!startIso) return "";
  const s = new Date(startIso);
  const day = s.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
  const t = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;
  return { day, time: endIso ? `${t(s)}–${t(new Date(endIso))}` : t(s) };
};
const fmtDuration = (start, end) => {
  if (!start || !end) return "";
  const mins = Math.round((new Date(end) - new Date(start)) / 60000);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/**
 * Bubble for message_type === 'study_invite': a free time we share, the
 * suggested course, and Yes / No for the person invited. Free-together time
 * is marigold with the lens, like on the Week screen.
 * PATCH /api/chats/<roomId>/messages/<msgId>/invite/ to answer.
 */
export default function StudyInviteBubble({ msg, mine, roomId, onUpdated }) {
  const meta = msg.metadata || {};
  const invStatus = meta.status || "pending";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  // The sender can't answer their own invite.
  const canRespond = !mine && invStatus === "pending";

  const respond = async (action) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/chats/${roomId}/messages/${msg.id}/invite/`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("failed");
      onUpdated?.(await res.json());
    } catch {
      setErr("Couldn't send your answer. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const when = fmtWhen(meta.proposed_start, meta.proposed_end);

  return (
    <div className={`px-1 my-1 flex ${mine ? "justify-end" : "justify-start"}`}>
      <div className="rounded-3xl overflow-hidden max-w-[300px] w-full bg-white border border-ink-15">
        <div className="px-4 pt-3.5 pb-3 flex items-start gap-3 bg-marigold-light">
          <span className="w-9 h-9 rounded-xl bg-marigold inline-flex items-center justify-center shrink-0" aria-hidden="true"><Lens size={16} /></span>
          <span className="min-w-0 flex flex-col">
            <span className="text-[13px] font-semibold text-marigold-dark">{mine ? "You suggested a study session" : "Study together?"}</span>
            <span className="t-display text-lg leading-tight">{when.day}</span>
            <span className="text-[15px]"><span className="font-mono">{when.time}</span> · {fmtDuration(meta.proposed_start, meta.proposed_end)}</span>
          </span>
        </div>
        <div className="px-4 py-3 flex flex-col gap-2.5">
          {meta.suggested_course_id && (
            <span className="self-start text-[13px] px-2.5 py-1 rounded-full bg-chip">
              {meta.suggested_course_name || `Course #${meta.suggested_course_id}`}
            </span>
          )}
          {invStatus === "accepted" ? (
            <span className="self-start text-[13px] font-semibold px-2.5 py-1 rounded-full bg-due-light text-due">Accepted</span>
          ) : invStatus === "declined" ? (
            <span className="self-start text-[13px] font-semibold px-2.5 py-1 rounded-full bg-chip text-ink-60">Declined</span>
          ) : canRespond ? (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => respond("accept")} className="flex-1 min-h-[44px] rounded-full text-[15px] font-semibold bg-cobalt text-white hover:bg-cobalt-dark disabled:opacity-50">
                Yes
              </button>
              <button type="button" disabled={busy} onClick={() => respond("decline")} className="flex-1 min-h-[44px] rounded-full text-[15px] font-semibold bg-white border border-ink-15 hover:bg-paper disabled:opacity-50">
                No
              </button>
            </div>
          ) : (
            <span className="text-[13px] text-ink-60">Waiting for an answer…</span>
          )}
          {err && <span role="alert" className="text-[13px] text-exam">{err}</span>}
        </div>
      </div>
    </div>
  );
}
