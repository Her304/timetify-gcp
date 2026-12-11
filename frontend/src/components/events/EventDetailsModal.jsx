import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { T, Icon, ProfileAvatar } from "@/components/shared/brand";
import { eventColor } from "@/components/shared/tokens";
import Sheet, { CloseButton } from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";
import { Tag } from "@/components/week/week-ui";
import { authenticatedFetch } from "@/utils/api";
import ConflictSheet from "./ConflictSheet";
import EventColorPicker from "./EventColorPicker";

const hm = (t) => String(t || "").slice(0, 5);

const fmtDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
};

const DAY_LONG = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };

const STATUS = {
  ACCEPTED: { tone: "going", label: "Going" },
  PENDING: { tone: "guess", label: "Invited" },
  DECLINED: { tone: "exam", label: "Can't go" },
  REQUESTED: { tone: "neutral", label: "Asked to join" },
};

const initial = (name) => (name?.[0] || "?").toUpperCase();

// The coloured band at the top: the event's own colour, white text (events
// are always solid so they never read as a course).
function Band({ event, onClose }) {
  const bg = eventColor(event.color);
  return (
    <div className="px-5 sm:px-6 pt-5 pb-5 text-white" style={{ background: bg }}>
      <div className="flex items-start justify-between gap-3">
        <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-white/80 pt-1">Event</span>
        {onClose && <CloseButton onClick={onClose} />}
      </div>
      <h2 className="t-display m-0 mt-1 text-[28px] leading-[1.05] break-words">{event.name}</h2>
      <p className="m-0 mt-1.5 text-[15px] text-white/90">
        {fmtDate(event.occurrence_date || event.date)} · <span className="font-mono">{hm(event.start_time)}–{hm(event.end_time)}</span>
      </p>
    </div>
  );
}

function EventDetailsContent({ event, currentUser, onClose, onChanged }) {
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState(null);
  const [joinConflicts, setJoinConflicts] = useState(null); // [] from a 409
  const [color, setColor] = useState(event.color || "cobalt");
  const [savingColor, setSavingColor] = useState(false);

  const isMine = !!event.is_mine;
  const myStatus = event.my_invite_status;
  const invites = Array.isArray(event.invites) ? event.invites : [];
  const chatRoomId = event.chat_room;
  const canRequestJoin = !isMine && !myStatus && event.visibility === "PUBLIC" && !!event.allow_join_requests;
  const api = import.meta.env.VITE_API_URL;

  const handleDelete = async () => {
    if (deleting) return;
    if (!confirmingDelete) { setConfirmingDelete(true); return; }
    setDeleting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${api}/api/events/${event.id}/`, { method: "DELETE" });
      if (!res.ok && res.status !== 204) throw new Error("delete failed");
      onChanged && onChanged();
      onClose && onClose();
    } catch {
      setError("Couldn't delete the event. Try again.");
      setDeleting(false);
    }
  };

  const recolor = async (next) => {
    if (next === color || savingColor) return;
    const prev = color;
    setColor(next);
    setSavingColor(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${api}/api/events/${event.id}/`, {
        method: "PATCH",
        body: JSON.stringify({ color: next }),
      });
      if (!res.ok) throw new Error("patch failed");
      onChanged && onChanged();
    } catch {
      setColor(prev);
      setError("Couldn't change the colour. Try again.");
    } finally {
      setSavingColor(false);
    }
  };

  const openChat = () => {
    if (!chatRoomId) return;
    navigate(`/chat/${chatRoomId}`);
    onClose && onClose();
  };

  const handleRequestJoin = async (resolution) => {
    if (requesting) return;
    setRequesting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${api}/api/events/${event.id}/request-join/`, {
        method: "POST",
        body: JSON.stringify(resolution ? { conflict_resolution: resolution } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "overlap") {
          // The requester says how they'd handle the clash; it's applied only
          // if the host accepts.
          setJoinConflicts(Array.isArray(data.conflicts) ? data.conflicts : []);
        } else if (data.detail === "already_invited") setError("You've already asked to join.");
        else if (data.detail) {
          const msg = String(data.detail).replace(/_/g, " ");
          setError(msg.charAt(0).toUpperCase() + msg.slice(1));
        } else setError("Couldn't send the request. Try again.");
        setRequesting(false);
        return;
      }
      setJoinConflicts(null);
      onChanged && onChanged();
      onClose && onClose();
    } catch {
      setError("Couldn't reach Timetify. Check your connection and try again.");
      setRequesting(false);
    }
  };

  const repeatLabel =
    event.is_repeating && event.repeat_days
      ? event.repeat_days.split(",").map((d) => DAY_LONG[d.trim().toUpperCase()] || d.trim()).join(", ")
      : null;

  return (
    <div className="flex flex-col gap-5">
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">
        {repeatLabel && (
          <>
            <dt className="text-ink-60">Repeats</dt>
            <dd className="m-0">Every {repeatLabel}</dd>
          </>
        )}
        {event.location && (
          <>
            <dt className="text-ink-60">Where</dt>
            <dd className="m-0 break-words">{event.location}</dd>
          </>
        )}
        <dt className="text-ink-60 self-center">Host</dt>
        <dd className="m-0 flex items-center gap-2">
          <ProfileAvatar
            profilePictureUrl={isMine ? currentUser?.profile_picture_url : event.creator_profile_picture_url}
            name={initial(event.creator_username)}
            size={28}
            bg={isMine ? T.cobalt : T.friend}
            fg={isMine ? T.sand : T.ink}
          />
          {isMine ? "You" : event.creator_username}
        </dd>
        {!isMine && myStatus && STATUS[myStatus] && (
          <>
            <dt className="text-ink-60 self-center">You</dt>
            <dd className="m-0"><Tag tone={STATUS[myStatus].tone}>{STATUS[myStatus].label}</Tag></dd>
          </>
        )}
      </dl>

      {isMine && (
        <section aria-labelledby="ev-colour" className="flex flex-col gap-2">
          <h3 id="ev-colour" className="m-0 text-sm font-semibold">Colour</h3>
          <EventColorPicker value={color} onChange={recolor} disabled={savingColor} />
        </section>
      )}

      {/* Invitees: the backend only sends these to the host and people going. */}
      {invites.length > 0 && (
        <section aria-labelledby="ev-people" className="flex flex-col gap-2">
          <h3 id="ev-people" className="m-0 text-sm font-semibold">People ({invites.length})</h3>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
            {invites.map((inv) => {
              const s = STATUS[inv.status] || STATUS.PENDING;
              return (
                <li key={inv.id} className="flex items-center gap-2.5 min-h-[44px] pl-1.5 pr-2 rounded-full bg-white border border-ink-15">
                  <ProfileAvatar profilePictureUrl={inv.invitee_profile_picture_url} name={initial(inv.invitee_username)} size={32} />
                  <span className="flex-1 min-w-0 truncate text-[15px]">{inv.invitee_username}</span>
                  <Tag tone={s.tone}>{s.label}</Tag>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {error && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}

      <div className="flex flex-wrap gap-2.5">
        {chatRoomId && (
          <button type="button" onClick={openChat} className={btnClass("ink")}>
            <Icon name="msg" size={18} stroke={2} /> Open chat
          </button>
        )}
        {isMine ? (
          <button type="button" onClick={handleDelete} disabled={deleting} className={btnClass(confirmingDelete ? "danger" : "danger-outline", "ml-auto")}>
            {deleting ? "Deleting…" : confirmingDelete ? "Tap again to delete" : "Delete event"}
          </button>
        ) : canRequestJoin ? (
          <button type="button" onClick={() => handleRequestJoin()} disabled={requesting} className={btnClass("primary", "ml-auto")}>
            {requesting ? "Sending…" : "Ask to join"}
          </button>
        ) : myStatus === "REQUESTED" ? (
          <button type="button" disabled className={btnClass("quiet", "ml-auto")}>Request sent</button>
        ) : null}
      </div>

      {joinConflicts && (
        <ConflictSheet
          variant="self"
          conflicts={joinConflicts}
          currentUserId={currentUser?.id}
          busy={requesting}
          declineLabel="Cancel request"
          onSkip={() => handleRequestJoin("skip")}
          onKeepBoth={() => handleRequestJoin("keep_both")}
          onDecline={() => setJoinConflicts(null)}
          onClose={() => setJoinConflicts(null)}
        />
      )}
    </div>
  );
}

// One event in an overlap list.
const EventChoice = ({ evt, active, onSelect }) => (
  <button
    type="button"
    onClick={() => onSelect(evt)}
    aria-pressed={active}
    className={`w-full min-h-[56px] flex items-center gap-3 rounded-2xl px-3 py-2 text-left transition-colors ${
      active ? "bg-ink text-sand" : "bg-white text-ink shadow-float hover:bg-paper"
    }`}
  >
    <span className="w-9 h-9 rounded-[10px] shrink-0" style={{ background: eventColor(evt.color) }} aria-hidden="true" />
    <span className="min-w-0 flex flex-col">
      <span className="text-[15px] font-semibold truncate">{evt.name}</span>
      <span className={`font-mono text-[13px] ${active ? "text-sand/75" : "text-ink-60"}`}>{hm(evt.start_time)}–{hm(evt.end_time)}</span>
    </span>
  </button>
);

/**
 * Pop-up for an event block. `cluster` holds several events when they
 * overlap (then a list to pick from); `event` opens one directly.
 */
export default function EventDetailsModal({ event, cluster, currentUser, onClose, onChanged }) {
  const [selected, setSelected] = useState(event || (cluster && cluster[0]));
  if (!selected) return null;
  const isCluster = cluster && cluster.length > 1;

  if (!isCluster) {
    return (
      <Sheet label={selected.name || "Event"} onClose={onClose} header={<Band event={selected} onClose={onClose} />} bodyClassName="pt-5">
        <EventDetailsContent key={selected.id} event={selected} currentUser={currentUser} onClose={onClose} onChanged={onChanged} />
      </Sheet>
    );
  }

  return (
    <Sheet eyebrow={`${cluster.length} events at this time`} label="Overlapping events" onClose={onClose} size="lg">
      <div className="grid gap-5 grid-cols-1 sm:grid-cols-[200px_1fr]">
        <div className="flex flex-col gap-2">
          {cluster.map((e, i) => (
            <EventChoice key={`ev-${e.id}-${i}`} evt={e} active={selected.id === e.id} onSelect={setSelected} />
          ))}
        </div>
        <div className="flex flex-col rounded-3xl overflow-hidden bg-cream border border-ink-15">
          <Band event={selected} />
          <div className="p-5">
            <EventDetailsContent key={selected.id} event={selected} currentUser={currentUser} onClose={onClose} onChanged={onChanged} />
          </div>
        </div>
      </div>
    </Sheet>
  );
}
