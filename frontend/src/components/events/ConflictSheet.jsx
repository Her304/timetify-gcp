import { Icon } from "@/components/shared/brand";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";

const hm = (t) => String(t || "").slice(0, 5);

// One clashing block: who, what, when.
function ConflictRow({ c, currentUserId }) {
  const who = c.user_id === currentUserId ? "You" : c.username;
  const what = c.kind === "course" ? c.course_id : `“${c.event_name}”`;
  return (
    <li className="flex items-center gap-3 min-h-[48px] px-3.5 py-2 rounded-2xl bg-white border border-exam/30">
      <span className="w-8 h-8 rounded-full bg-exam-light text-exam inline-flex items-center justify-center shrink-0" aria-hidden="true">
        <Icon name={c.kind === "course" ? "file" : "calendar"} size={16} stroke={2} />
      </span>
      <span className="min-w-0 flex flex-col">
        <span className="text-[15px] font-semibold truncate">{what}</span>
        <span className="text-[13px] text-ink-60">
          {who} · {c.day} <span className="font-mono">{hm(c.start_time)}–{hm(c.end_time)}</span>
        </span>
      </span>
    </li>
  );
}

/**
 * Shown when a new or accepted event clashes with an existing class or event.
 *
 * Variants:
 *   "creator" — the creator's own schedule clashes. Skip / keep both / change time.
 *   "self"    — an invitee accepting (or a requester asking to join) has a
 *               clash. Skip / keep both / decline (or cancel).
 *   "host"    — someone the creator invited is busy; the creator can't decide
 *               for them. Invite anyway / change time / don't create.
 *
 * Only the buttons whose handler is passed render. onSkip/onKeepBoth resolve
 * with the matching conflict_resolution.
 */
export default function ConflictSheet({
  variant = "self",
  conflicts = [],
  currentUserId,
  busy = false,
  onSkip,
  onKeepBoth,
  onChangeTiming,
  onLetDecide,
  onDelete,
  onDecline,
  declineLabel = "Decline",
  onClose,
}) {
  const heading =
    variant === "host" ? "Someone you invited is busy"
    : variant === "creator" ? "This clashes with your schedule"
    : "You have a time clash";

  const blurb =
    variant === "host"
      ? "They'll choose for themselves when they reply. Invite them anyway, or pick another time."
      : variant === "self"
      ? "Skip the clashing block so only this event shows, or keep both on your schedule."
      : "Skip the clashing block so only this event shows that day, or keep both.";

  return (
    <Sheet eyebrow="Time clash" title={heading} onClose={onClose || (() => {})} size="sm" zIndex={60}>
      <p className="m-0 text-[15px] text-ink-60">{blurb}</p>
      <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-2">
        {conflicts.map((c, i) => (
          <ConflictRow key={`${c.kind}-${c.user_id}-${i}`} c={c} currentUserId={currentUserId} />
        ))}
      </ul>
      <div className="flex flex-col gap-2 mt-5">
        {onSkip && <button type="button" onClick={onSkip} disabled={busy} className={btnClass("primary", "w-full")}>Skip the clashing block</button>}
        {onLetDecide && <button type="button" onClick={onLetDecide} disabled={busy} className={btnClass("primary", "w-full")}>Invite anyway</button>}
        {onKeepBoth && <button type="button" onClick={onKeepBoth} disabled={busy} className={btnClass("outline", "w-full")}>Keep both</button>}
        {onChangeTiming && <button type="button" onClick={onChangeTiming} disabled={busy} className={btnClass("outline", "w-full")}>Change the time</button>}
        {onDecline && <button type="button" onClick={onDecline} disabled={busy} className={btnClass("quiet", "w-full")}>{declineLabel}</button>}
        {onDelete && <button type="button" onClick={onDelete} disabled={busy} className={btnClass("danger-outline", "w-full")}>Don't create the event</button>}
      </div>
    </Sheet>
  );
}
