import { useState } from "react";
import { Icon, Lens } from "@/components/shared/brand";
import { eventColor } from "@/components/shared/tokens";
import { authenticatedFetch } from "@/utils/api";

const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};
const hm = (t) => String(t || "").slice(0, 5);

// An event posted into a chat (the /create wizard). The host sees "You're
// hosting"; everyone else answers Going / Can't go right here. Until you
// answer it's an invite: dashed marigold with the lens, like on the Week
// screen. Once you're in, it takes the event's solid colour.
export default function EventCardBubble({ msg, currentUserId }) {
  const meta = msg.metadata || {};
  const isCreator = msg.sender_id === currentUserId;

  // null = not answered yet, 'ACCEPTED', 'DECLINED'
  const [rsvpStatus, setRsvpStatus] = useState(meta.my_rsvp_status || null);
  const [loading, setLoading] = useState(false);

  const handleRsvp = async (newStatus) => {
    if (loading || isCreator) return;
    setLoading(true);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/events/${meta.event_id}/rsvp/`, {
        method: "POST",
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setRsvpStatus(data.status || newStatus);
      }
    } catch {
      // Nothing changed; the buttons stay as they were.
    } finally {
      setLoading(false);
    }
  };

  const going = isCreator || rsvpStatus === "ACCEPTED";
  const invite = !isCreator && !rsvpStatus;
  const bg = eventColor(meta.color);

  return (
    <div className="flex flex-col items-start px-1 my-1">
      <div
        className={`rounded-3xl overflow-hidden max-w-[320px] w-full bg-white ${invite ? "border-2 border-dashed border-marigold" : "border border-ink-15"}`}
      >
        <div
          className={`px-4 pt-3.5 pb-3 flex items-start gap-3 ${going ? "text-white" : "text-ink"}`}
          style={going ? { background: bg } : invite ? { background: "#FFF6E0" } : { background: "#F4EFE4" }}
        >
          <span
            className={`w-9 h-9 rounded-xl inline-flex items-center justify-center shrink-0 ${going ? "bg-white/20" : invite ? "bg-marigold" : "bg-chip"}`}
            aria-hidden="true"
          >
            {invite ? <Lens size={16} /> : <Icon name="calendar" size={18} stroke={2} />}
          </span>
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="t-display text-lg leading-tight break-words">{meta.name || "Event"}</span>
            <span className={`text-[13px] ${going ? "text-white/85" : "text-ink-60"}`}>
              {isCreator ? "You're hosting" : `From ${meta.creator_username || msg.sender_username}`}
            </span>
          </span>
        </div>

        <div className="px-4 py-3 flex flex-col gap-1.5 text-[15px]">
          <span className="flex items-center gap-2">
            <Icon name="clock" size={16} stroke={2} color="#5D5850" />
            <span>{fmtDate(meta.date)} · <span className="font-mono">{hm(meta.start_time)}–{hm(meta.end_time)}</span></span>
          </span>
          {meta.location && (
            <span className="flex items-center gap-2 min-w-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5D5850" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
                <circle cx="12" cy="9" r="2.5" />
              </svg>
              <span className="truncate">{meta.location}</span>
            </span>
          )}
        </div>

        <div className="px-4 pb-3.5 flex items-center gap-2">
          {isCreator ? null : rsvpStatus === "ACCEPTED" ? (
            <>
              <span className="text-[13px] font-semibold px-2.5 py-1 rounded-full bg-due-light text-due">Going</span>
              <button type="button" onClick={() => handleRsvp("DECLINED")} disabled={loading} className="min-h-[40px] px-2 text-[13px] font-semibold text-ink-60 hover:text-ink disabled:opacity-40">
                Can't go after all
              </button>
            </>
          ) : rsvpStatus === "DECLINED" ? (
            <>
              <span className="text-[13px] font-semibold px-2.5 py-1 rounded-full bg-chip text-ink-60">Can't go</span>
              <button type="button" onClick={() => handleRsvp("ACCEPTED")} disabled={loading} className="min-h-[40px] px-2 text-[13px] font-semibold text-cobalt hover:text-ink disabled:opacity-40">
                I can go now
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleRsvp("ACCEPTED")}
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-full text-[15px] font-semibold bg-cobalt text-white hover:bg-cobalt-dark disabled:opacity-40"
              >
                {loading ? "…" : "Going"}
              </button>
              <button
                type="button"
                onClick={() => handleRsvp("DECLINED")}
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-full text-[15px] font-semibold bg-white border border-ink-15 text-ink hover:bg-paper disabled:opacity-40"
              >
                {loading ? "…" : "Can't go"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
