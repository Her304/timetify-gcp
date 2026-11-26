import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { T, FF, Lens, ProfileAvatar, Icon } from "@/components/shared/brand";
import { authenticatedFetch } from "@/utils/api";
import SnapViewerModal from "@/components/snap/SnapViewerModal";
import ReportModal from "@/components/shared/ReportModal";
import GroupInfoModal from "@/components/chat/GroupInfoModal";
import StudyInviteBubble from "@/components/study/StudyInviteBubble";
import FindTimeSheet from "@/components/study/FindTimeSheet";
import { SlashCommandMenu, ChatEventWizard } from "@/components/chat/ChatEventWizard";
import EventCardBubble from "@/components/chat/EventCardBubble";

const MAX_LEN = 2000;
const COUNTER_THRESHOLD = 1800;

// Resolve relative /media/... URLs the same way SnapViewerModal does, so
// thumbnails work in local dev and pass through in prod.
const resolveSnapUrl = (url) => {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${import.meta.env.VITE_API_URL}${url}`;
};

// IG-style reply preview shown above a message bubble whose `replied_snap`
// is set. Compact 4:5 thumb + course chip + 50-char caption snippet. When the
// snap is gone (media purged or is_removed), the thumb slot is a muted "snap
// expired" placeholder so the reply still has context.
function SnapReplyCard({ snap, mine }) {
  if (!snap) return null;
  const expired = !!(snap.is_expired || snap.is_removed);
  const thumbUrl = expired ? null : resolveSnapUrl(snap.thumbnail_url);
  return (
    <div
      className="mb-1 flex items-stretch gap-2 rounded-xl overflow-hidden max-w-[240px]"
      style={{
        background: mine ? T.cobaltLt : T.paper,
        border: `1px solid ${mine ? T.cobaltLine : T.ink15}`,
      }}
    >
      <div
        className="flex-shrink-0 flex items-center justify-center"
        style={{ width: 44, height: 56, background: '#000' }}
      >
        {thumbUrl && snap.media_type === 'photo' && (
          <img src={thumbUrl} alt="" className="w-full h-full object-cover" />
        )}
        {thumbUrl && snap.media_type === 'video' && (
          <video src={thumbUrl} muted preload="metadata" className="w-full h-full object-cover" />
        )}
        {!thumbUrl && (
          <span className="text-[8px] uppercase tracking-widest text-white/60" style={{ fontFamily: FF.mono }}>
            ×
          </span>
        )}
      </div>
      <div className="flex-1 py-1.5 pr-2 min-w-0">
        <div className="text-[11px] leading-none" style={{ color: T.ink60, fontFamily: FF.mono }}>
          {expired ? 'Snap · expired' : `Snap · ${snap.course_code || ''}`.trim()}
        </div>
        <div className="text-[13px] mt-0.5 truncate" style={{ color: T.ink, fontFamily: FF.sans }}>
          {expired ? 'This snap is no longer available' : (snap.caption_preview || snap.uploader_username)}
        </div>
      </div>
    </div>
  );
}

// Reply-to-message preview. Renders above the bubble whose `reply_to` is set.
// Soft-deleted parents render with a [removed] placeholder so the conversation
// still has context.
function MessageReplyCard({ parent, mine }) {
  if (!parent) return null;
  const removed = !!parent.is_removed;
  return (
    <div
      className="mb-1 px-2.5 py-1.5 rounded-xl max-w-[280px] flex items-center gap-1.5"
      style={{
        background: mine ? T.cobaltLt : T.paper,
        borderLeft: `3px solid ${mine ? T.cobalt : T.ink40}`,
      }}
    >
      <span className="text-[12px] font-semibold flex-shrink-0" style={{ color: T.ink60 }}>
        {parent.sender_username}
      </span>
      <span
        className="text-[13px] truncate"
        style={{ color: removed ? T.ink60 : T.ink, fontStyle: removed ? 'italic' : 'normal' }}
      >
        {removed ? 'Message removed' : parent.content_preview}
      </span>
    </div>
  );
}

const POLL_INTERVAL = 5000;
const TIMESTAMP_GAP_MS = 5 * 60 * 1000;
const SENDER_RUN_GAP_MS = 2 * 60 * 1000;
const TEXTAREA_LINE_PX = 22;
const TEXTAREA_MAX_LINES = 5;

// 24-hour, like the rest of the app ("09:05").
const formatBubbleTime = (iso) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const formatLastSeen = (iso) => {
  if (!iso) return null;
  const ageMs = Date.now() - new Date(iso).getTime();
  if (ageMs < 5 * 60 * 1000) return "Active now";
  const mins = Math.floor(ageMs / 60000);
  if (mins < 60) return `Active ${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `Active ${hrs} h ago`;
  const d = new Date(iso);
  return `Last seen ${d.toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
};

// In group chats only. Mono-styled `avatar · username` line above the first
// bubble of a continuous run from the same sender, so a thread with multiple
// participants is readable without coloring every author differently.
const SenderLabel = ({ username, profilePictureUrl }) => {
  if (!username) return null;
  return (
    <div className="flex items-center gap-1.5 mt-1 mb-0.5 ml-1">
      <ProfileAvatar profilePictureUrl={profilePictureUrl} name={username[0].toUpperCase()} size={20} />
      <span className="text-[12px] font-semibold" style={{ color: T.ink60 }}>
        {username}
      </span>
    </div>
  );
};

// One chat bubble. `mine` flips alignment + color; `__pending` dims it, `__failed`
// surfaces a retry control supplied by the parent.  For non-own bubbles, the
// ⋮ overflow button (hover-revealed on desktop, always faintly visible on
// touch) opens an inline popover with "report message". `showSender` is set in
// group rooms to prepend a sender label above the first bubble of each run.
const Bubble = ({ msg, mine, showTime, showSender, onRetry, onReport, onReply }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const longPressTimer = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [menuOpen]);

  // Long-press on mobile opens the menu; we cancel on touchend / move.
  // Own bubbles get a menu too (reply only — no report yourself).
  const handleTouchStart = () => {
    if (msg.is_removed) return;
    longPressTimer.current = setTimeout(() => setMenuOpen(true), 450);
  };
  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  if (msg.is_removed) {
    return (
      <div className={`flex flex-col ${mine ? "items-end" : "items-start"} px-1`}>
        {showSender && !mine && (
          <SenderLabel username={msg.sender_username} profilePictureUrl={msg.sender_profile_picture_url} />
        )}
        {msg.reply_to && <MessageReplyCard parent={msg.reply_to} mine={mine} />}
        {msg.replied_snap && <SnapReplyCard snap={msg.replied_snap} mine={mine} />}
        <div
          className="px-3.5 py-2 rounded-[20px] max-w-[78%] italic text-[15px] leading-snug border border-ink-15"
          style={{ color: T.ink60, background: T.paper }}
        >
          Message removed
        </div>
      </div>
    );
  }

  return (
    <div className={`flex flex-col ${mine ? "items-end" : "items-start"} px-1 group`}>
      {showSender && !mine && (
        <SenderLabel username={msg.sender_username} />
      )}
      {msg.reply_to && <MessageReplyCard parent={msg.reply_to} mine={mine} />}
      {msg.replied_snap && <SnapReplyCard snap={msg.replied_snap} mine={mine} />}
      <div className={`flex items-end gap-1.5 max-w-[88%] ${mine ? "flex-row-reverse" : ""}`}>
        <div
          className={`px-3.5 py-2 rounded-[20px] whitespace-pre-wrap break-words text-[15px] leading-snug ${mine ? "rounded-br-md" : "rounded-bl-md border border-ink-15"}`}
          style={{
            background: mine ? T.cobalt : "#fff",
            color: mine ? "#fff" : T.ink,
            opacity: msg.__pending ? 0.6 : 1,
            fontFamily: FF.sans,
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={clearLongPress}
          onTouchMove={clearLongPress}
          onContextMenu={(e) => {
            e.preventDefault();
            setMenuOpen(true);
          }}
        >
          {msg.content}
        </div>
        {!msg.__pending && (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="Message options"
              className="w-8 h-8 rounded-full flex items-center justify-center opacity-40 group-hover:opacity-90 focus-visible:opacity-100 transition-opacity"
              style={{ background: "transparent" }}
            >
              <Icon name="dots" size={14} color={T.ink60} stroke={2.4} />
            </button>
            {menuOpen && (
              <div
                className={`absolute z-20 ${mine ? "right-0" : "left-0"} top-full mt-1 min-w-[170px] rounded-2xl shadow-float overflow-hidden`}
                style={{ background: "#fff", border: `1px solid ${T.ink15}` }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onReply?.(msg);
                  }}
                  className="w-full min-h-[44px] px-3.5 text-[15px] text-left flex items-center gap-2.5 hover:bg-paper"
                  style={{ color: T.ink }}
                >
                  <Icon name="chevL" size={16} color={T.ink} stroke={2} />
                  Reply
                </button>
                {!mine && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onReport?.(msg);
                    }}
                    className="w-full min-h-[44px] px-3.5 text-[15px] text-left flex items-center gap-2.5 hover:bg-exam-light"
                    style={{ color: T.exam }}
                  >
                    <Icon name="flag" size={16} color={T.exam} stroke={2} />
                    Report
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
      {showTime && (
        <span className="text-[11px] mt-1 px-1" style={{ color: T.ink60, fontFamily: FF.mono }}>
          {formatBubbleTime(msg.created_at)}
        </span>
      )}
      {msg.__failed && (
        <button
          type="button"
          onClick={() => onRetry && onRetry(msg)}
          className="min-h-[32px] text-[13px] mt-0.5 px-1 font-semibold hover:underline"
          style={{ color: T.exam }}
        >
          Not sent · Try again
        </button>
      )}
    </div>
  );
};

const DAYS_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

const toMins = (hhmm) => {
  if (!hhmm) return 0;
  const [h, m] = String(hhmm).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

// Mirror SnapViewerModal: relative /media/... paths get the API base prefix
// in local dev; signed/absolute URLs from GCS pass through untouched.
const resolveMediaUrl = (url) => {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${import.meta.env.VITE_API_URL}${url}`;
};

export const ChatThread = ({ currentUser, allClasses = [], snapsByCourse = {} }) => {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [room, setRoom] = useState(null);
  // DESC order (newest first) — matches API response shape. Rendered with
  // flex-col-reverse so visual order is ascending (oldest top, newest bottom)
  // and new messages naturally appear at the bottom without manual scrolling.
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  // Reply draft: target message whose id we'll attach to the next send. Cleared
  // after a successful (or attempted) send, or via the chip's × button.
  const [replyDraft, setReplyDraft] = useState(null);
  const [olderLoading, setOlderLoading] = useState(false);
  const [olderExhausted, setOlderExhausted] = useState(false);
  // Restriction state: same shape as SnapCaptureModal's banner. Set
  // proactively from /api/restrictions/my/ on mount, or reactively when
  // POST /api/chats/<id>/messages/ returns 403 with `detail='restricted'`.
  const [restriction, setRestriction] = useState(null);

  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);

  const textareaRef = useRef(null);
  const topSentinelRef = useRef(null);
  const scrollContainerRef = useRef(null);

  const API = import.meta.env.VITE_API_URL;
  const isGroup = room?.room_type === "group";
  const otherUser = !isGroup ? room?.other_user || null : null;
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [findTimeOpen, setFindTimeOpen] = useState(false);
  // Friend list for the GroupInfoModal's add-members picker. Lazy-loaded on
  // open so we don't pay the fetch when the user is just chatting.
  const [friendsForGroup, setFriendsForGroup] = useState([]);
  useEffect(() => {
    if (!groupInfoOpen || friendsForGroup.length > 0) return;
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/friends/`);
        if (!res.ok) return;
        const data = await res.json();
        setFriendsForGroup(data || []);
      } catch {
        // network blip — modal still works without; user just sees "no more friends to add"
      }
    })();
  }, [groupInfoOpen, API, friendsForGroup.length]);

  const markRead = useCallback(async () => {
    try {
      await authenticatedFetch(`${API}/api/chats/${roomId}/read/`, { method: "POST" });
    } catch {
      // ok — server-side last_read_at update is best-effort; the badge poll resolves it
    }
  }, [API, roomId]);

  // Proactive restriction probe — runs once per mount.  Saves the user a
  // round-trip of typing-then-failing if they're currently barred.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/restrictions/my/`);
        if (cancelled || !res.ok) return;
        const data = await res.json();
        const chatRestrictions = (data.restrictions || []).filter(
          (r) => r.restriction_type === "chat_messaging" || r.restriction_type === "both",
        );
        if (chatRestrictions.length > 0) setRestriction(chatRestrictions[0]);
      } catch {
        // Fail-open — the POST will surface the restriction if there really is one.
      }
    })();
    return () => { cancelled = true; };
  }, [API]);

  // Initial load + reset on roomId change.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setMessages([]);
    setOlderExhausted(false);
    const load = async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/chats/${roomId}/`);
        if (cancelled) return;
        if (!res.ok) {
          setError(res.status === 403 ? "forbidden" : "not_found");
          setLoading(false);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setRoom(data);
        setMessages(data.messages || []);
        setLoading(false);
        markRead();
      } catch {
        if (!cancelled) {
          setError("network");
          setLoading(false);
        }
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [API, roomId, markRead]);

  // 5s poll while the tab is visible. Refetches the latest 50 and merges by id
  // so any older messages loaded via pagination stay put. Marks read when an
  // incoming message from the other user arrives while we're visible.
  useEffect(() => {
    let stopped = false;
    let intervalId = null;

    const tick = async () => {
      if (stopped || document.visibilityState !== "visible") return;
      try {
        const res = await authenticatedFetch(`${API}/api/chats/${roomId}/`);
        if (stopped || !res.ok) return;
        const data = await res.json();
        if (stopped) return;
        let hasIncoming = false;
        setMessages((prev) => {
          const byId = new Map(prev.map((m) => [m.id, m]));
          for (const m of data.messages || []) {
            if (!byId.has(m.id) && m.sender_id !== currentUser?.id) hasIncoming = true;
            byId.set(m.id, m);
          }
          return Array.from(byId.values()).sort((a, b) => {
            const at = new Date(a.created_at).getTime();
            const bt = new Date(b.created_at).getTime();
            return bt - at;
          });
        });
        if (hasIncoming) markRead();
      } catch {
        // transient — next tick will retry
      }
    };

    const start = () => {
      if (intervalId) return;
      intervalId = setInterval(tick, POLL_INTERVAL);
    };
    const stop = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") {
        tick();
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onVis);
    return () => {
      stopped = true;
      stop();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onVis);
    };
  }, [API, roomId, currentUser?.id, markRead]);

  // Load older messages when the top sentinel comes into view. The sentinel
  // sits at the visual top of the list which, under flex-col-reverse, maps
  // to the LAST item in our DESC array (the oldest message).
  useEffect(() => {
    if (loading || olderExhausted || messages.length === 0) return;
    const node = topSentinelRef.current;
    if (!node) return;
    const obs = new IntersectionObserver(
      async (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (olderLoading) return;
        const oldest = messages[messages.length - 1];
        if (!oldest) return;
        setOlderLoading(true);
        try {
          const res = await authenticatedFetch(
            `${API}/api/chats/${roomId}/messages/?before=${oldest.id}`
          );
          if (!res.ok) return;
          const data = await res.json();
          const older = data.messages || [];
          if (older.length === 0) {
            setOlderExhausted(true);
            return;
          }
          setMessages((prev) => {
            const byId = new Map(prev.map((m) => [m.id, m]));
            for (const m of older) byId.set(m.id, m);
            return Array.from(byId.values()).sort((a, b) => {
              const at = new Date(a.created_at).getTime();
              const bt = new Date(b.created_at).getTime();
              return bt - at;
            });
          });
        } catch {
          // swallow; user can scroll up again to retry
        } finally {
          setOlderLoading(false);
        }
      },
      { root: scrollContainerRef.current, threshold: 0.1 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, [API, roomId, loading, messages, olderLoading, olderExhausted]);

  // Autosize the input: re-measure on every text change, capped at 5 lines.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, TEXTAREA_LINE_PX * TEXTAREA_MAX_LINES + 16);
    el.style.height = `${next}px`;
  }, [text]);

  const doSend = async (content, tempId, replyToId) => {
    try {
      const body = { content };
      if (replyToId) body.reply_to_id = replyToId;
      const res = await authenticatedFetch(`${API}/api/chats/${roomId}/messages/`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      if (res.status === 403) {
        // Read the body once — if it's a restriction payload, flip the input
        // into the banner state and roll back the optimistic bubble entirely
        // (the user can read what they typed in their head; we don't keep a
        // failed-bubble around because retry won't help).
        const data = await res.json().catch(() => ({}));
        if (data.detail === "restricted") {
          setRestriction({
            restriction_type: data.restriction_type,
            expires_at: data.expires_at,
            offense_count: data.offense_count,
          });
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          return;
        }
        if (data.detail === "blocked") {
          // Block in either direction — different banner copy than restriction.
          setRestriction({ restriction_type: "blocked", expires_at: null, offense_count: null });
          setMessages((prev) => prev.filter((m) => m.id !== tempId));
          return;
        }
      }
      if (!res.ok) throw new Error("send_failed");
      const real = await res.json();
      setMessages((prev) => prev.map((m) => (m.id === tempId ? real : m)));
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === tempId ? { ...m, __pending: false, __failed: true } : m
        )
      );
    }
  };

  const handleSend = async () => {
    const content = text.trim();
    if (!content || content.length > MAX_LEN || sending) return;
    setSending(true);
    const tempId = `pending-${Date.now()}`;
    const replySnapshot = replyDraft;
    const optimistic = {
      id: tempId,
      sender_id: currentUser?.id,
      sender_username: currentUser?.username,
      content,
      is_removed: false,
      created_at: new Date().toISOString(),
      reply_to: replySnapshot
        ? {
            id: replySnapshot.id,
            sender_username: replySnapshot.sender_username,
            content_preview: (replySnapshot.content || "").slice(0, 80),
            is_removed: !!replySnapshot.is_removed,
          }
        : null,
      __pending: true,
    };
    setMessages((prev) => [optimistic, ...prev]);
    setText("");
    setReplyDraft(null);
    await doSend(content, tempId, replySnapshot?.id);
    setSending(false);
  };

  const handleRetry = async (failedMsg) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === failedMsg.id ? { ...m, __pending: true, __failed: false } : m
      )
    );
    await doSend(failedMsg.content, failedMsg.id, failedMsg.reply_to?.id);
  };

  const handleReply = (target) => {
    setReplyDraft(target);
    textareaRef.current?.focus();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      setSlashMenuOpen(false);
      setWizardOpen(false);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!slashMenuOpen && !wizardOpen) handleSend();
    }
  };

  const handleTextChange = (e) => {
    const val = e.target.value.slice(0, MAX_LEN);
    setText(val);
    if (val === "/") {
      setSlashMenuOpen(true);
      setWizardOpen(false);
    } else if (val === "" || !val.startsWith("/")) {
      setSlashMenuOpen(false);
    }
  };

  const handleSlashSelect = (type) => {
    setSlashMenuOpen(false);
    setText("");
    if (type === "event") setWizardOpen(true);
  };

  const handleWizardCreated = (eventData) => {
    setWizardOpen(false);
    // The backend already posted the event_card message; next poll picks it up.
    // For instant feedback, inject an optimistic card into the message list.
    const meta = eventData || {};
    const cardMsg = {
      id: `event-card-${Date.now()}`,
      sender_id: currentUser?.id,
      sender_username: currentUser?.username,
      message_type: "event_card",
      metadata: {
        event_id: meta.id,
        name: meta.name,
        date: meta.date,
        start_time: meta.start_time,
        end_time: meta.end_time,
        location: meta.location || "",
        creator_username: currentUser?.username,
        my_rsvp_status: "ACCEPTED",
      },
      content: meta.name || "",
      is_removed: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [cardMsg, ...prev]);
  };

  // Precompute which bubbles get a timestamp underneath:
  // - newest message always shows time
  // - any message where the gap to the next-older message is > 5 min
  const showTimeByIdx = useMemo(() => {
    const flags = new Array(messages.length).fill(false);
    for (let j = 0; j < messages.length; j++) {
      if (j === 0) {
        flags[j] = true;
        continue;
      }
      const older = messages[j + 1];
      if (!older) {
        flags[j] = true;
        continue;
      }
      const gap = new Date(messages[j].created_at).getTime() - new Date(older.created_at).getTime();
      if (gap > TIMESTAMP_GAP_MS) flags[j] = true;
    }
    return flags;
  }, [messages]);

  // In group rooms only: which bubbles need a sender label above them. The
  // array is DESC and rendered with flex-col-reverse, so the "previous bubble
  // in visual order" is the next array index. Show the label on the first
  // bubble of each continuous run (different sender OR > 2-min gap).
  const showSenderByIdx = useMemo(() => {
    if (!isGroup) return new Array(messages.length).fill(false);
    const flags = new Array(messages.length).fill(false);
    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      if (msg.sender_id === currentUser?.id) continue;
      const prevInVisual = messages[j + 1];
      if (!prevInVisual) {
        flags[j] = true;
        continue;
      }
      const sameSender = prevInVisual.sender_id === msg.sender_id;
      const gap = new Date(msg.created_at).getTime() - new Date(prevInVisual.created_at).getTime();
      if (!sameSender || gap > SENDER_RUN_GAP_MS) flags[j] = true;
    }
    return flags;
  }, [messages, isGroup, currentUser?.id]);

  const charsLeft = MAX_LEN - text.length;
  const showCounter = text.length >= COUNTER_THRESHOLD;
  const canSend = text.trim().length > 0 && text.length <= MAX_LEN && !sending;
  const lastSeenLabel = otherUser ? formatLastSeen(otherUser.last_seen) : null;

  // Side panel: classes today that both me and other_user are enrolled in.
  // Match the WeekView convention — allClasses entries carry `day` (MON..SUN)
  // and `owner` ("Me" or a friend's username). Intersect by base_course so a
  // lecture+lab pair on either side still aligns. Highlight whichever entry
  // is currently in session.
  const today = DAYS_SHORT[new Date().getDay()];
  const sharedClassesToday = useMemo(() => {
    if (!otherUser || !Array.isArray(allClasses) || allClasses.length === 0) return [];
    const myTodayByCourse = new Map();
    const theirCourseIds = new Set();
    for (const c of allClasses) {
      if (c.day !== today) continue;
      const key = c.base_course || c.course_id;
      if (!key) continue;
      if (c.owner === "Me") {
        if (!myTodayByCourse.has(key)) myTodayByCourse.set(key, c);
      } else if (c.owner === otherUser.username) {
        theirCourseIds.add(key);
      }
    }
    const out = [];
    for (const [key, cls] of myTodayByCourse) {
      if (theirCourseIds.has(key)) out.push(cls);
    }
    out.sort((a, b) => toMins(a.start_time) - toMins(b.start_time));
    return out;
  }, [otherUser, allClasses, today]);

  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const happeningNowKey = useMemo(() => {
    const live = sharedClassesToday.find(
      (c) => toMins(c.start_time) <= nowMins && nowMins < toMins(c.end_time)
    );
    return live ? live.base_course || live.course_id : null;
  }, [sharedClassesToday, nowMins]);

  // Other user's snaps posted today and visible to me. snapsByCourse already
  // applies the server-side visibility rules (uploader OR all_friends-of-current-friends
  // OR selected allowlist), so a simple username + today filter is enough.
  const theirSnapsToday = useMemo(() => {
    if (!otherUser || !snapsByCourse) return [];
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const seen = new Set();
    const out = [];
    for (const list of Object.values(snapsByCourse)) {
      for (const s of list || []) {
        if (s.uploader_username !== otherUser.username) continue;
        if (new Date(s.created_at) < startOfDay) continue;
        if (seen.has(s.id)) continue;
        seen.add(s.id);
        out.push(s);
      }
    }
    out.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    return out;
  }, [otherUser, snapsByCourse]);

  const [snapViewerIdx, setSnapViewerIdx] = useState(null);
  const snapViewerOpen = snapViewerIdx != null && theirSnapsToday.length > 0;

  // Report-message popover: opening a ReportModal targeting the chosen message id.
  const [reportingMsg, setReportingMsg] = useState(null);

  return (
    <div
      className="flex flex-col md:flex-row gap-4 w-full mx-auto"
      style={{ maxWidth: 1100, minHeight: "calc(100dvh - 120px)" }}
    >
      <div
        className="flex flex-col flex-1 bg-white rounded-3xl overflow-hidden md:max-w-[640px] shadow-float"
        style={{ minHeight: "calc(100dvh - 120px)", maxHeight: "calc(100dvh - 120px)" }}
      >
      {/* Header */}
      <div
        className="flex items-center gap-3 px-3 py-3 border-b"
        style={{ borderColor: T.ink15, background: "#fff" }}
      >
        <button
          type="button"
          onClick={() => navigate("/feed")}
          className="w-11 h-11 flex items-center justify-center rounded-full hover:bg-ink-8 transition-colors shrink-0"
          aria-label="Back to Feed"
        >
          <Icon name="chevL" size={22} color={T.ink} stroke={2} />
        </button>
        {isGroup ? (
          <button
            type="button"
            onClick={() => setGroupInfoOpen(true)}
            className="flex items-center gap-3 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
          >
            {/* avatar cluster (up to 3) */}
            <div className="relative w-10 h-10 flex-shrink-0">
              {(room?.members || []).slice(0, 3).map((m, j) => (
                <div
                  key={m.id}
                  className="absolute"
                  style={{
                    left: j === 0 ? 0 : j === 1 ? 12 : 6,
                    top: j === 2 ? 14 : 0,
                    zIndex: 3 - j,
                  }}
                >
                  <ProfileAvatar
                    profilePictureUrl={m.profile_picture_url}
                    name={m.username[0].toUpperCase()}
                    size={24}
                    ring="#fff"
                  />
                </div>
              ))}
            </div>
            <div className="flex-1 min-w-0">
              <div className="t-display text-xl leading-tight truncate">{room?.name || "Group"}</div>
              <div className="text-[13px] text-ink-60">{(room?.members || []).length} members · Tap for info</div>
            </div>
          </button>
        ) : otherUser ? (
          <>
            <ProfileAvatar
              profilePictureUrl={otherUser.profile_picture_url}
              name={otherUser.username[0].toUpperCase()}
              size={40}
            />
            <div className="flex-1 min-w-0">
              <div className="t-display text-xl leading-tight truncate">{otherUser.username}</div>
              {lastSeenLabel && <div className="text-[13px] text-ink-60">{lastSeenLabel}</div>}
            </div>
            <button
              type="button"
              onClick={() => setFindTimeOpen(true)}
              className="flex-shrink-0 min-h-[44px] flex items-center gap-1.5 px-3.5 rounded-full text-[15px] font-semibold transition-colors bg-marigold text-ink hover:bg-[#F5A800]"
              title="Find a time to study together"
            >
              <Icon name="clock" size={18} color={T.ink} stroke={2} />
              <span className="hidden sm:inline">Find a time</span>
              <span className="sm:hidden">Time</span>
            </button>
          </>
        ) : loading ? (
          <div className="text-[15px] text-ink-60">Loading…</div>
        ) : (
          <div className="text-[15px] text-ink-60">Chat</div>
        )}
      </div>

      {/* Message list */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto"
        style={{ background: T.cream }}
      >
        {loading ? (
          <div className="h-full flex items-center justify-center">
            <span className="text-[15px] text-ink-60">Loading…</span>
          </div>
        ) : error ? (
          <div className="h-full flex items-center justify-center px-6 text-center">
            <div>
              <div className="t-display text-2xl mb-2">
                {error === "forbidden" ? "This chat isn't yours" : "Chat not found"}
              </div>
              <button
                type="button"
                onClick={() => navigate("/feed")}
                className="mt-3 min-h-[44px] px-5 rounded-full text-[15px] font-semibold bg-ink text-sand"
              >
                Back to Feed
              </button>
            </div>
          </div>
        ) : messages.length === 0 ? (
          <div className="h-full flex items-center justify-center px-6 text-center">
            <div>
              <div className="t-display text-2xl">
                {isGroup ? `Say hello in ${room?.name || "this group"}` : `Say hello to ${otherUser?.username}`}
              </div>
              <p className="m-0 mt-1 text-[15px] text-ink-60">Type / to plan an event together.</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col-reverse gap-1.5 py-4 px-3 min-h-full">
            {messages.map((m, idx) => (
              m.message_type === "study_invite" ? (
                <StudyInviteBubble
                  key={m.id}
                  msg={m}
                  mine={m.sender_id === currentUser?.id}
                  roomId={roomId}
                  onUpdated={(updated) =>
                    setMessages((prev) => prev.map((x) => x.id === updated.id ? updated : x))
                  }
                />
              ) : m.message_type === "event_card" ? (
                <EventCardBubble
                  key={m.id}
                  msg={m}
                  currentUserId={currentUser?.id}
                />
              ) : (
                <Bubble
                  key={m.id}
                  msg={m}
                  mine={m.sender_id === currentUser?.id}
                  showTime={showTimeByIdx[idx]}
                  showSender={showSenderByIdx[idx]}
                  onRetry={handleRetry}
                  onReport={(target) => setReportingMsg(target)}
                  onReply={handleReply}
                />
              )
            ))}
            {/* Sentinel sits at the *visual* top under flex-col-reverse (DOM-last). */}
            {!olderExhausted && (
              <div ref={topSentinelRef} className="h-4 flex items-center justify-center">
                {olderLoading && (
                  <span className="text-[13px] text-ink-60">
                    Loading earlier messages…
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Input bar — replaced by a restriction banner when the user is barred
          from chat (either via FunctionRestriction or a mutual UserBlock). */}
      {restriction ? (
        <ChatRestrictionBanner restriction={restriction} />
      ) : (
        <div
          className="border-t px-3 py-2.5 relative"
          style={{ borderColor: T.ink15, background: "#fff" }}
        >
          {slashMenuOpen && !wizardOpen && (
            <SlashCommandMenu
              onSelect={handleSlashSelect}
              onDismiss={() => setSlashMenuOpen(false)}
            />
          )}
          {wizardOpen && (
            <ChatEventWizard
              roomId={roomId}
              memberIds={
                isGroup
                  ? (room?.members || []).map((m) => m.id).filter((id) => id !== currentUser?.id)
                  : otherUser ? [otherUser.id] : []
              }
              onClose={() => setWizardOpen(false)}
              onCreated={handleWizardCreated}
            />
          )}
          {replyDraft && (
            <div
              className="mb-2 pl-3 pr-1 py-1 rounded-2xl flex items-center gap-2"
              style={{ background: T.cobaltLt, borderLeft: `3px solid ${T.cobalt}` }}
            >
              <span className="text-[13px] font-semibold flex-shrink-0" style={{ color: T.ink60 }}>
                Replying to {replyDraft.sender_username}
              </span>
              <span
                className="text-[13px] truncate flex-1 min-w-0"
                style={{ color: replyDraft.is_removed ? T.ink60 : T.ink, fontStyle: replyDraft.is_removed ? "italic" : "normal" }}
              >
                {replyDraft.is_removed ? "Message removed" : (replyDraft.content || "").slice(0, 60)}
              </span>
              <button
                type="button"
                onClick={() => setReplyDraft(null)}
                aria-label="Cancel reply"
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 hover:bg-white/60"
              >
                <Icon name="x" size={16} color={T.ink60} stroke={2} />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={handleTextChange}
              onKeyDown={onKeyDown}
              placeholder={
                isGroup
                  ? `Message ${room?.name || "the group"}`
                  : `Message ${otherUser?.username || ""}`
              }
              rows={1}
              disabled={loading || error}
              aria-label="Message"
              className="flex-1 resize-none px-4 py-2.5 rounded-[22px] outline-none text-base leading-snug placeholder:text-ink-40 disabled:opacity-50 focus:border-cobalt"
              style={{
                fontFamily: FF.sans,
                background: T.paper,
                color: T.ink,
                border: `1px solid ${T.ink15}`,
                maxHeight: TEXTAREA_LINE_PX * TEXTAREA_MAX_LINES + 16,
              }}
            />
            <button
              type="button"
              onClick={handleSend}
              disabled={!canSend}
              className="w-11 h-11 rounded-full flex items-center justify-center transition-opacity disabled:opacity-30 shrink-0"
              style={{ background: T.cobalt, color: "#fff" }}
              aria-label="Send"
            >
              {sending ? (
                <span className="inline-block w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
                </svg>
              )}
            </button>
          </div>
          {showCounter && (
            <div
              className="text-right text-[10px] mt-1 px-1"
              style={{
                color: charsLeft <= 50 ? T.exam : T.ink60,
                fontFamily: FF.mono,
              }}
            >
              {charsLeft} characters left
            </div>
          )}
        </div>
      )}
      </div>
      {/* Side panel: shared classes today + their snaps today.
          Mobile: stacks under the chat column (scroll to see).
          Desktop: pinned to the right of the chat. */}
      <aside
        className="flex flex-col gap-3 md:w-[320px] md:flex-shrink-0 md:overflow-y-auto"
        style={{ maxHeight: "calc(100dvh - 120px)" }}
      >
        {isGroup ? (
          <>
            <GroupMembersCard
              room={room}
              currentUserId={currentUser?.id}
              onOpenInfo={() => setGroupInfoOpen(true)}
            />
            <GroupSharedClassesCard
              room={room}
              allClasses={allClasses}
              myUsername={currentUser?.username}
            />
          </>
        ) : (
          <>
            <SharedClassesCard
              otherUser={otherUser}
              classes={sharedClassesToday}
              happeningNowKey={happeningNowKey}
            />
            <TheirSnapsCard
              otherUser={otherUser}
              snaps={theirSnapsToday}
              onOpenViewer={(i) => setSnapViewerIdx(i)}
            />
          </>
        )}
      </aside>
      {snapViewerOpen && (
        <SnapViewerModal
          courseLabel={otherUser?.username || ""}
          snaps={theirSnapsToday}
          onClose={() => setSnapViewerIdx(null)}
          onChanged={() => setSnapViewerIdx(null)}
        />
      )}
      {reportingMsg && (
        <ReportModal
          contentType="chat_message"
          targetId={reportingMsg.id}
          targetLabel={`a message from ${reportingMsg.sender_username || otherUser?.username || ""}`}
          onClose={() => setReportingMsg(null)}
        />
      )}
      {groupInfoOpen && isGroup && room && (
        <GroupInfoModal
          room={room}
          friendsList={friendsForGroup}
          currentUserId={currentUser?.id}
          onClose={() => setGroupInfoOpen(false)}
          onUpdated={(next) => setRoom((prev) => ({ ...prev, ...next }))}
          onLeft={() => {
            setGroupInfoOpen(false);
            navigate("/feed");
          }}
          onFindTime={() => { setGroupInfoOpen(false); setFindTimeOpen(true); }}
        />
      )}
      {findTimeOpen && room && (
        <FindTimeSheet
          userIds={
            isGroup
              ? (room.members || []).map((m) => m.id).filter((id) => id !== currentUser?.id)
              : otherUser ? [otherUser.id] : []
          }
          roomId={roomId}
          onClose={() => setFindTimeOpen(false)}
          onInviteSent={(msg) =>
            setMessages((prev) => [msg, ...prev])
          }
        />
      )}
    </div>
  );
};

// Side cards live below so the main component stays focused on chat behavior.

const hm = (t) => String(t || "").slice(0, 5);

const SideCard = ({ title, count, children }) => (
  <section className="bg-white rounded-3xl shadow-float p-5 flex flex-col gap-3">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="t-display m-0 text-xl">{title}</h2>
      {count > 0 && <span className="text-[13px] text-ink-60">{count}</span>}
    </div>
    {children}
  </section>
);

// A class you share today: marigold + the lens, solid while it's on.
const SharedClassRow = ({ c, live, members }) => (
  <div className={`rounded-2xl px-3.5 py-3 flex items-start gap-3 ${live ? "bg-marigold" : "bg-marigold-light"}`}>
    <span className="w-6 h-6 mt-0.5 rounded-full bg-white/70 inline-flex items-center justify-center shrink-0" aria-hidden="true"><Lens size={12} /></span>
    <span className="min-w-0 flex-1 flex flex-col">
      <span className="flex items-center gap-2">
        <span className="text-[15px] font-semibold truncate flex-1">{c.course || c.course_id}</span>
        {live && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-white text-marigold-dark shrink-0">Now</span>}
        {members && <span className="text-[13px] text-marigold-dark shrink-0">{members} of you</span>}
      </span>
      <span className="text-[13px] text-marigold-dark">
        <span className="font-mono">{hm(c.start_time)}–{hm(c.end_time)}</span>{c.location ? ` · ${c.location}` : ""}
      </span>
    </span>
  </div>
);

const SharedClassesCard = ({ otherUser, classes, happeningNowKey }) => {
  if (!otherUser) return null;
  return (
    <SideCard title="Shared classes today" count={classes.length}>
      {classes.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">No shared class today.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {classes.map((c) => {
            const key = c.base_course || c.course_id;
            return <SharedClassRow key={`${key}-${c.start_time}`} c={c} live={happeningNowKey === key} />;
          })}
        </div>
      )}
    </SideCard>
  );
};

const TheirSnapsCard = ({ otherUser, snaps, onOpenViewer }) => {
  if (!otherUser) return null;
  return (
    <SideCard title="Their snaps today" count={snaps.length}>
      {snaps.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">No snaps from {otherUser.username} today.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {snaps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onOpenViewer(i)}
              className="relative rounded-2xl overflow-hidden bg-ink aspect-[4/5] hover:opacity-90 transition-opacity"
              aria-label={`Open snap ${i + 1}${s.course_code ? `, ${s.course_code}` : ""}`}
            >
              {s.media_type === "video" ? (
                <video src={resolveMediaUrl(s.media_url)} className="absolute inset-0 w-full h-full object-cover" muted playsInline preload="metadata" />
              ) : (
                <img src={resolveMediaUrl(s.media_url)} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
              )}
              {s.course_code && (
                <span className="absolute bottom-1 left-1 right-1 text-[11px] px-1 py-0.5 rounded-md text-center truncate bg-ink/60 text-white font-mono">
                  {s.course_code}
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </SideCard>
  );
};

const GroupMembersCard = ({ room, currentUserId, onOpenInfo }) => {
  const members = room?.members || [];
  return (
    <SideCard title="Members" count={members.length}>
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {members.map((m) => (
          <li key={m.id} className="flex items-center gap-2.5">
            <ProfileAvatar
              profilePictureUrl={m.profile_picture_url}
              name={m.username[0].toUpperCase()}
              size={32}
              bg={m.id === currentUserId ? T.cobalt : T.friend}
              fg={m.id === currentUserId ? T.sand : T.ink}
            />
            <span className="text-[15px] truncate flex-1">
              {m.username}
              {m.id === currentUserId && <span className="text-ink-60"> (you)</span>}
            </span>
            {m.is_admin && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-chip text-ink-60">Admin</span>}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onOpenInfo} className="self-start min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
        Manage group
      </button>
    </SideCard>
  );
};

const GroupSharedClassesCard = ({ room, allClasses, myUsername }) => {
  // Classes today that 2+ group members take. Uses App's allClasses rows
  // (`day` MON..SUN, `owner` = username or "Me").
  const today = DAYS_SHORT[new Date().getDay()];
  const nowMins = new Date().getHours() * 60 + new Date().getMinutes();
  const memberUsernames = useMemo(() => new Set((room?.members || []).map((m) => m.username)), [room]);

  const sharedToday = useMemo(() => {
    if (!Array.isArray(allClasses) || allClasses.length === 0 || memberUsernames.size === 0) return [];
    const byCourse = new Map(); // key -> { cls, owners:Set, count }
    for (const c of allClasses) {
      if (c.day !== today) continue;
      const owner = c.owner === "Me" ? myUsername : c.owner;
      if (!owner || !memberUsernames.has(owner)) continue;
      const key = c.base_course || c.course_id;
      if (!key) continue;
      const rec = byCourse.get(key) || { cls: c, owners: new Set(), count: 0 };
      rec.owners.add(owner);
      rec.count = rec.owners.size;
      // Prefer my own row so the times match my schedule.
      if (owner === myUsername) rec.cls = c;
      byCourse.set(key, rec);
    }
    return Array.from(byCourse.values())
      .filter((r) => r.count >= 2)
      .map((r) => ({ ...r.cls, _members: r.count }))
      .sort((a, b) => toMins(a.start_time) - toMins(b.start_time));
  }, [allClasses, today, memberUsernames, myUsername]);

  return (
    <SideCard title="Shared classes today" count={sharedToday.length}>
      {sharedToday.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">No shared class today.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {sharedToday.map((c) => {
            const key = c.base_course || c.course_id;
            const live = toMins(c.start_time) <= nowMins && nowMins < toMins(c.end_time);
            return <SharedClassRow key={`${key}-${c.start_time}`} c={c} live={live} members={c._members} />;
          })}
        </div>
      )}
    </SideCard>
  );
};

// Stands in for the input bar when chat is disabled; same footprint, so the
// layout doesn't jump when a restriction lands mid-session.
const ChatRestrictionBanner = ({ restriction }) => {
  const blocked = restriction.restriction_type === "blocked";
  let copy;
  if (blocked) {
    copy = "You and this person can't message each other.";
  } else if (restriction.expires_at) {
    const d = new Date(restriction.expires_at);
    const date = d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    copy = `Messaging is paused after a moderation decision. You can send messages again on ${date} at ${time}.`;
  } else {
    copy = "Messaging is paused after a moderation decision. Contact us to have it lifted.";
  }
  return (
    <div className="border-t border-ink-15 px-4 py-4 flex items-start gap-3 bg-white">
      <span className="w-10 h-10 rounded-full bg-exam-light text-exam inline-flex items-center justify-center shrink-0">
        <Icon name="lock" size={18} stroke={2} />
      </span>
      <div className="flex-1">
        <p className="m-0 text-[15px] font-semibold">{blocked ? "Blocked" : "Messaging paused"}</p>
        <p className="m-0 text-[13px] text-ink-60 leading-snug">{copy}</p>
      </div>
    </div>
  );
};

export default ChatThread;
