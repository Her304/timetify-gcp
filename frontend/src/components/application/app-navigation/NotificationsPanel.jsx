import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { T, Icon, Lens, ProfileAvatar } from "@/components/shared/brand";
import Sheet, { CloseButton, FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { Tag } from "@/components/week/week-ui";
import { authenticatedFetch } from "@/utils/api";
import ConflictSheet from "@/components/events/ConflictSheet";

const timeAgo = (iso, now) => {
  const diff = Math.floor((now - new Date(iso)) / 60000);
  if (diff < 1) return "Just now";
  if (diff < 60) return `${diff} min ago`;
  const h = Math.floor(diff / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Yesterday" : `${d} days ago`;
};

// Short status for report rows. Mirrors the backend enum.
const REPORT_STATUS_LABEL = {
  pending: "Queued",
  ai_reported: "Reviewed",
  appeal_pending: "Appeal in review",
  appeal_analyzed: "Appeal in review",
  third_loop: "Appeal in review",
  enforced: "Upheld",
  appeal_upheld: "No violation",
  warned: "Warning",
  admin_removed: "Removed",
  admin_dismissed: "Dismissed",
};

const contentWord = (ct) => (ct === "snap" ? "snap" : "message");
const hm = (t) => String(t || "").slice(0, 5);

// "Fri 27 Nov · 18:00" from a date-only ISO string and "HH:MM:SS".
const fmtEventWhen = (dateIso, start) => {
  if (!dateIso) return "";
  const [y, m, d] = dateIso.split("-").map(Number);
  const day = y && m && d
    ? new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })
    : dateIso;
  return start ? `${day} · ${hm(start)}` : day;
};

const fmtStudyWhen = (startIso, endIso) => {
  if (!startIso) return "";
  const s = new Date(startIso);
  const t = (d) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  const day = s.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return endIso ? `${day} · ${t(s)}–${t(new Date(endIso))}` : `${day} · ${t(s)}`;
};

const initial = (name) => (name?.[0] || "?").toUpperCase();

function AppealModal({ reportId, onClose, onSubmitted }) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    const trimmed = reason.trim();
    if (!trimmed) { setError("Write a short explanation first."); return; }
    setSubmitting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/appeals/`, {
        method: "POST",
        body: JSON.stringify({ report: reportId, reason: trimmed }),
      });
      if (res.ok) { onSubmitted?.(); return; }
      const data = await res.json().catch(() => ({}));
      const msg = String(data.detail || "Couldn't send the appeal.").replace(/_/g, " ");
      setError(msg.charAt(0).toUpperCase() + msg.slice(1));
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet title="Appeal this report" onClose={onClose} size="sm" zIndex={70}>
      <p className="m-0 text-[15px] text-ink-60">Tell us why the report is wrong. A second, independent review runs automatically.</p>
      <div className="mt-4">
        <FieldLabel htmlFor="appeal-reason">Your explanation</FieldLabel>
        <textarea
          id="appeal-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value.slice(0, 4000))}
          rows={5}
          className={fieldClass("py-3 resize-none")}
        />
        <p className="m-0 mt-1 text-right font-mono text-xs text-ink-60">{reason.length}/4000</p>
      </div>
      {error && <p role="alert" className="m-0 mt-2 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}
      <div className="flex gap-2.5 mt-4">
        <button type="button" onClick={onClose} className={btnClass("outline")}>Cancel</button>
        <button type="button" onClick={submit} disabled={submitting} className={btnClass("primary", "flex-1")}>
          {submitting ? "Sending…" : "Send appeal"}
        </button>
      </div>
    </Sheet>
  );
}

function ReportDocPreview({ doc }) {
  const [expanded, setExpanded] = useState(false);
  if (!doc) return null;
  const long = doc.length > 220;
  return (
    <div>
      <p className="m-0 text-[13px] leading-snug text-ink-60 whitespace-pre-wrap">{expanded || !long ? doc : `${doc.slice(0, 220)}…`}</p>
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="min-h-[36px] text-[13px] font-semibold text-cobalt hover:text-ink">
          {expanded ? "Show less" : "Show the full review"}
        </button>
      )}
    </div>
  );
}

const Section = ({ title, count, children }) => (
  <section className="border-t border-ink-15 first:border-t-0 py-1.5">
    <h3 className="m-0 px-4 pt-2 pb-1 flex items-center gap-2 font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">
      {title}
      {count ? <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-cobalt text-white text-[11px] inline-flex items-center justify-center normal-case tracking-normal">{count}</span> : null}
    </h3>
    <ul className="m-0 p-0 list-none">{children}</ul>
  </section>
);

// One row: avatar, two lines, optional actions on the right.
const Row = ({ avatar, title, sub, right, onClick }) => {
  const body = (
    <>
      {avatar}
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[15px] font-semibold truncate">{title}</span>
        {sub && <span className="text-[13px] text-ink-60 truncate">{sub}</span>}
      </span>
      {right}
    </>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className="w-full min-h-[60px] px-4 py-2 flex items-center gap-3 text-left hover:bg-paper">{body}</button>
      ) : (
        <div className="min-h-[60px] px-4 py-2 flex items-center gap-3">{body}</div>
      )}
    </li>
  );
};

const Face = ({ url, name, size = 40 }) => <ProfileAvatar profilePictureUrl={url} name={initial(name)} size={size} />;

// Yes / no pair for anything that needs an answer.
const Answer = ({ onYes, onNo, yesLabel, noLabel }) => (
  <span className="flex gap-1.5 shrink-0">
    <button type="button" onClick={onYes} aria-label={yesLabel} className="w-11 h-11 rounded-full bg-cobalt text-white inline-flex items-center justify-center hover:bg-cobalt-dark">
      <Icon name="check" size={18} stroke={2.4} />
    </button>
    <button type="button" onClick={onNo} aria-label={noLabel} className="w-11 h-11 rounded-full bg-white border border-ink-15 text-ink-60 inline-flex items-center justify-center hover:bg-paper">
      <Icon name="x" size={18} stroke={2} />
    </button>
  </span>
);

export const NotificationsPanel = ({ notifications, loading, currentUser, onRespondToRequest, onRespondToEventInvite, onClose, onRefresh, variant = "dropdown" }) => {
  const navigate = useNavigate();
  const isFullscreen = variant === "fullscreen";
  // The panel mounts each time it opens, so "now" at mount is current enough
  // for "5 min ago" and the 7-day cut-off (and keeps render pure).
  const [now] = useState(() => Date.now());
  const [appealingReportId, setAppealingReportId] = useState(null);
  // A 409 clash on accepting an invite, held so the user can choose skip /
  // keep both / decline before the accept is re-sent.
  const [inviteConflict, setInviteConflict] = useState(null); // { id, conflicts }
  const [resolving, setResolving] = useState(false);

  const shellCls = isFullscreen
    ? "w-full h-full bg-cream flex flex-col overflow-hidden"
    : "absolute right-0 top-full mt-2 w-[24rem] max-w-[calc(100vw-2rem)] bg-cream rounded-[22px] shadow-float border border-ink-15 z-50 overflow-hidden flex flex-col max-h-[80vh]";

  const acceptEventInvite = async (id, resolution) => {
    setResolving(true);
    const r = await onRespondToEventInvite?.(id, "accept", resolution);
    setResolving(false);
    if (r && !r.ok && r.data?.error === "overlap") {
      setInviteConflict({ id, conflicts: Array.isArray(r.data.conflicts) ? r.data.conflicts : [] });
    } else {
      setInviteConflict(null);
    }
  };

  const header = (
    <div className="px-4 py-3 flex items-center justify-between border-b border-ink-15 bg-cream shrink-0">
      <h2 className="t-display m-0 text-[22px]">Notifications</h2>
      <CloseButton onClick={onClose} className="!shadow-none !bg-transparent hover:!bg-ink-8" />
    </div>
  );

  if (loading || !notifications) {
    return (
      <div className={shellCls} role={isFullscreen ? undefined : "dialog"} aria-label="Notifications">
        {header}
        <div className="flex flex-col gap-2 p-4">
          {[1, 2].map((i) => <div key={i} className="h-14 bg-ink-8 rounded-2xl animate-pulse" />)}
        </div>
      </div>
    );
  }

  const {
    friend_requests = [],
    new_snaps = [],
    live_class_alerts = [],
    reports_received = [],
    reports_filed = [],
    event_invites = [],
    event_join_requests = [],
    event_invite_responses = [],
    study_invites = [],
  } = notifications;

  // Answers to my invites from the last 7 days.
  const recentResponses = event_invite_responses.filter(
    (r) => r.responded_at && (now - new Date(r.responded_at).getTime()) / 86400000 <= 7
  );

  const isEmpty = ![
    friend_requests, new_snaps, live_class_alerts, reports_received, reports_filed,
    event_invites, event_join_requests, recentResponses, study_invites,
  ].some((l) => l.length);

  const openChat = (roomId) => {
    if (!roomId) return;
    navigate(`/chat/${roomId}`);
    onClose?.();
  };

  return (
    <>
      <div className={shellCls} role={isFullscreen ? undefined : "dialog"} aria-label="Notifications">
        {header}
        <div className="flex-1 min-h-0 overflow-y-auto pb-2">
          {isEmpty && (
            <div className="px-6 py-12 flex flex-col items-center gap-2 text-center">
              <span className="w-12 h-12 rounded-full bg-cobalt-light text-cobalt inline-flex items-center justify-center"><Icon name="check" size={22} stroke={2.4} /></span>
              <p className="m-0 text-[17px] font-semibold">You're all caught up</p>
              <p className="m-0 text-[15px] text-ink-60">Invites, friend requests and snaps show up here.</p>
            </div>
          )}

          {friend_requests.length > 0 && (
            <Section title="Friend requests" count={friend_requests.length}>
              {friend_requests.map((req) => (
                <Row
                  key={req.id}
                  avatar={<Face url={req.profile_picture_url} name={req.username} />}
                  title={req.username}
                  sub={[req.major, req.grad_year && `Class of ${req.grad_year}`].filter(Boolean).join(" · ")}
                  right={<Answer yesLabel={`Accept ${req.username}`} noLabel={`Decline ${req.username}`} onYes={() => onRespondToRequest(req.id, "accept")} onNo={() => onRespondToRequest(req.id, "reject")} />}
                />
              ))}
            </Section>
          )}

          {event_invites.length > 0 && (
            <Section title="Invites" count={event_invites.length}>
              {event_invites.map((inv) => (
                <Row
                  key={inv.id}
                  avatar={
                    <span className="relative shrink-0">
                      <Face url={inv.event_creator_profile_picture_url} name={inv.event_creator_username} />
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-marigold inline-flex items-center justify-center ring-2 ring-cream"><Lens size={11} /></span>
                    </span>
                  }
                  title={inv.event_name}
                  sub={[inv.event_creator_username, fmtEventWhen(inv.event_date, inv.event_start_time), inv.event_location].filter(Boolean).join(" · ")}
                  right={<Answer yesLabel={`Go to ${inv.event_name}`} noLabel={`Can't go to ${inv.event_name}`} onYes={() => acceptEventInvite(inv.id)} onNo={() => onRespondToEventInvite?.(inv.id, "decline")} />}
                />
              ))}
            </Section>
          )}

          {/* Creator side: same PATCH endpoint as invites; the backend
              dispatches on the row's status (REQUESTED → creator path). */}
          {event_join_requests.length > 0 && (
            <Section title="Asking to join" count={event_join_requests.length}>
              {event_join_requests.map((req) => (
                <Row
                  key={req.id}
                  avatar={<Face url={req.requester_profile_picture_url} name={req.requester_username} />}
                  title={`${req.requester_username} wants to join`}
                  sub={[req.event_name, fmtEventWhen(req.event_date, req.event_start_time), req.event_location].filter(Boolean).join(" · ")}
                  right={<Answer yesLabel={`Let ${req.requester_username} join`} noLabel={`Turn down ${req.requester_username}`} onYes={() => onRespondToEventInvite?.(req.id, "accept")} onNo={() => onRespondToEventInvite?.(req.id, "decline")} />}
                />
              ))}
            </Section>
          )}

          {recentResponses.length > 0 && (
            <Section title="Replies to your invites">
              {recentResponses.map((res) => {
                const yes = res.status === "ACCEPTED";
                return (
                  <Row
                    key={res.id}
                    avatar={<Face url={res.invitee_profile_picture_url} name={res.invitee_username} />}
                    title={res.event_name}
                    sub={`${res.invitee_username} · ${timeAgo(res.responded_at, now)}`}
                    right={<Tag tone={yes ? "going" : "exam"} className="shrink-0">{yes ? "Going" : "Can't go"}</Tag>}
                  />
                );
              })}
            </Section>
          )}

          {/* Answered inside the chat, where StudyInviteBubble has context. */}
          {study_invites.length > 0 && (
            <Section title="Study invites" count={study_invites.length}>
              {study_invites.map((inv) => (
                <Row
                  key={inv.id}
                  onClick={() => openChat(inv.room_id)}
                  avatar={<Face url={inv.sender_profile_picture_url} name={inv.sender_username} />}
                  title={`${inv.sender_username} wants to study`}
                  sub={fmtStudyWhen(inv.proposed_start, inv.proposed_end)}
                  right={<Icon name="chevR" size={18} color={T.ink60} stroke={2} />}
                />
              ))}
            </Section>
          )}

          {reports_received.length > 0 && (
            <Section title="Reports about you" count={reports_received.filter((r) => r.can_appeal).length || null}>
              {reports_received.map((rep) => (
                <li key={rep.id} className="px-4 py-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <Tag tone={rep.can_appeal ? "exam" : "neutral"} className="shrink-0">{REPORT_STATUS_LABEL[rep.status] || rep.status}</Tag>
                      <span className="text-[15px] font-semibold truncate">Your {contentWord(rep.content_type)} was reported</span>
                    </span>
                    <span className="text-[13px] text-ink-60 shrink-0">{timeAgo(rep.created_at, now)}</span>
                  </div>
                  <ReportDocPreview doc={rep.report_document} />
                  {rep.can_appeal && (
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => setAppealingReportId(rep.id)} className={btnClass("primary", "!min-h-[40px] !px-4")}>Appeal</button>
                      {rep.appeal_deadline && (
                        <span className="text-[13px] text-ink-60">
                          Until {new Date(rep.appeal_deadline).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </Section>
          )}

          {reports_filed.length > 0 && (
            <Section title="Your reports">
              {reports_filed.map((rep) => (
                <li key={rep.id} className="px-4 py-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <Tag className="shrink-0">{REPORT_STATUS_LABEL[rep.status] || rep.status}</Tag>
                      <span className="text-[15px] font-semibold truncate">You reported a {contentWord(rep.content_type)}</span>
                    </span>
                    <span className="text-[13px] text-ink-60 shrink-0">{timeAgo(rep.created_at, now)}</span>
                  </div>
                  <ReportDocPreview doc={rep.report_document} />
                </li>
              ))}
            </Section>
          )}

          {new_snaps.length > 0 && (
            <Section title="New snaps" count={new_snaps.length}>
              {new_snaps.map((snap) => (
                <Row
                  key={snap.id}
                  avatar={<Face url={snap.uploader_profile_picture_url} name={snap.uploader_username} />}
                  title={snap.uploader_username}
                  sub={[snap.course_code, timeAgo(snap.created_at, now)].filter(Boolean).join(" · ")}
                  right={<span className="w-2.5 h-2.5 rounded-full bg-cobalt shrink-0" aria-label="New" />}
                />
              ))}
            </Section>
          )}

          {live_class_alerts.length > 0 && (
            <Section title="In class now">
              {live_class_alerts.map((alert) => (
                <li key={alert.course_id} className="px-4 py-3 flex flex-col gap-2">
                  <span className="text-[15px]"><span className="font-mono">{alert.course_id}</span> {alert.course_name && <span className="text-ink-60">· {alert.course_name}</span>}</span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    {alert.friends.map((f) => <Face key={f.id} url={f.profile_picture_url} name={f.username} size={28} />)}
                    <span className="text-[13px] text-ink-60 ml-1">{alert.friend_count} {alert.friend_count === 1 ? "friend" : "friends"} in class</span>
                  </span>
                </li>
              ))}
            </Section>
          )}
        </div>
      </div>

      {appealingReportId && (
        <AppealModal
          reportId={appealingReportId}
          onClose={() => setAppealingReportId(null)}
          onSubmitted={() => {
            setAppealingReportId(null);
            // Refetch so the appealed row drops out of can_appeal and the
            // bell badge updates.
            onRefresh?.();
          }}
        />
      )}
      {inviteConflict && (
        <ConflictSheet
          variant="self"
          conflicts={inviteConflict.conflicts}
          currentUserId={currentUser?.id}
          busy={resolving}
          declineLabel="Decline invite"
          onSkip={() => acceptEventInvite(inviteConflict.id, "skip")}
          onKeepBoth={() => acceptEventInvite(inviteConflict.id, "keep_both")}
          onDecline={async () => {
            const id = inviteConflict.id;
            setInviteConflict(null);
            await onRespondToEventInvite?.(id, "decline");
          }}
          onClose={() => setInviteConflict(null)}
        />
      )}
    </>
  );
};
