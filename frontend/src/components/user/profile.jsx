import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import { authenticatedFetch } from "../../utils/api";
import { T, ProfileAvatar, Icon, Toggle } from "@/components/shared/brand";
import { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { CourseCalendarExportModal } from "@/components/add/CalendarExport";
import FriendDetailsModal from "@/components/user/FriendDetailsModal";
import AgentAccessSection from "@/components/user/AgentAccessSection";
import { courseColorMap, baseCode } from "@/utils/course-colors";
import { useBreakpoint } from "@/hooks/use-breakpoint";

const API = import.meta.env.VITE_API_URL;
const PROFILE_PIC_MAX_BYTES = 5 * 1024 * 1024;

// Downscale to ≤1024px on the long edge and re-encode as JPEG @ 0.7. Mirrors
// the snap pipeline so phone-camera uploads don't ship 4 MB of raw selfie.
async function compressProfileImage(file, { maxDim = 1024, quality = 0.7 } = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("decode failed"));
      im.src = url;
    });
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
    if (!blob) return file;
    const base = (file.name || "profile").replace(/\.[^.]+$/, "");
    return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

const hm = (t) => String(t || "").slice(0, 5);
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
// "2026-09-08" → "8 Sep 2026", read as a calendar date (no time-zone shift).
const fmtDay = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};
const firstError = (err, key) => {
  const v = err?.[key];
  return Array.isArray(v) ? v[0] : v || null;
};

// White card with a Fraunces heading; the building block of the page.
const Card = ({ title, aside, children, className = "", id }) => (
  <section aria-labelledby={id} className={`bg-white rounded-3xl shadow-float p-5 md:p-6 flex flex-col gap-4 ${className}`}>
    {title && (
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="t-display m-0 text-2xl">{title}</h2>
        {aside}
      </div>
    )}
    {children}
  </section>
);

// Collapsible settings row: title + hint, opens in place.
function Disclosure({ title, hint, open, onToggle, children }) {
  return (
    <div className="bg-white rounded-3xl shadow-float overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full min-h-[64px] px-5 md:px-6 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-paper transition-colors"
      >
        <span className="min-w-0 flex flex-col">
          <span className="text-[17px] font-semibold">{title}</span>
          {hint && <span className="text-[13px] text-ink-60">{hint}</span>}
        </span>
        <Icon name={open ? "chevU" : "chevD"} size={20} color={T.ink60} stroke={2} />
      </button>
      {open && <div className="px-5 md:px-6 pb-5 pt-1">{children}</div>}
    </div>
  );
}

function NotiRow({ title, hint, checked, onChange, busy }) {
  return (
    <div className="py-3 flex items-center justify-between gap-4">
      <span className="min-w-0 flex flex-col">
        <span className="text-[15px] font-semibold">{title}</span>
        <span className="text-[13px] text-ink-60">{hint}</span>
      </span>
      <Toggle checked={checked} onChange={onChange} disabled={busy} ariaLabel={title} />
    </div>
  );
}

// Small pill used for picking friends into a snap group.
const PickPill = ({ on, onClick, children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`min-h-[36px] px-3.5 rounded-full text-sm transition-colors ${on ? "bg-cobalt text-white" : "bg-white border border-ink-15 text-ink hover:bg-paper"}`}
  >
    {children}
  </button>
);

const Stat = ({ value, label, first }) => (
  <div className={`flex flex-col items-center gap-0.5 ${first ? "" : "border-l border-ink-15"}`}>
    <span className="t-display text-[28px] leading-none">{value}</span>
    <span className="text-[13px] text-ink-60">{label}</span>
  </div>
);

/**
 * Account card: username, email, school and picture, saved together. Keyed
 * on the account by the parent, so a server refresh of the user resets it.
 */
function AccountCard({ currentUser, setCurrentUser, onEmailPending, saved, setSaved }) {
  const initial = {
    username: currentUser.username || "",
    email: currentUser.email || "",
    university: currentUser.university || "",
    major: currentUser.major || "",
    grad_year: currentUser.grad_year || "",
  };
  const [form, setForm] = useState(initial);
  const [picture, setPicture] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const dirty = picture || Object.keys(initial).some((k) => String(form[k]).trim() !== String(initial[k]));
  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setSaved(false); };

  const pickPicture = async (e) => {
    const raw = e.target.files?.[0];
    e.target.value = "";
    if (!raw) return;
    if (raw.size > PROFILE_PIC_MAX_BYTES) {
      setError({ profile_picture: ["Pictures can be up to 5 MB."] });
      return;
    }
    setError(null);
    let file = raw;
    try { file = await compressProfileImage(raw); } catch (err) { console.warn("profile pic compression failed; uploading original", err); }
    setPicture(file);
    setSaved(false);
    const reader = new FileReader();
    reader.onload = (evt) => setPreview(evt.target.result);
    reader.readAsDataURL(file);
  };

  const save = async (e) => {
    e.preventDefault();
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      const nextUsername = form.username.trim();
      const nextEmail = form.email.trim();
      const usernameChanged = nextUsername !== currentUser.username;
      // Compared case-insensitively — the server normalises it too.
      const emailChanged = nextEmail.toLowerCase() !== (currentUser.email || "").toLowerCase();

      const body = new FormData();
      // Username applies at once (validated server-side). Email is NOT sent
      // here — it goes through the verify-the-new-address flow below.
      if (usernameChanged) body.append("username", nextUsername);
      body.append("university", form.university);
      body.append("major", form.major);
      body.append("grad_year", form.grad_year);
      if (picture) body.append("profile_picture", picture);

      const res = await authenticatedFetch(`${API}/api/user/`, { method: "PATCH", body });
      if (!res.ok) { setError(await res.json()); return; }
      const data = await res.json();
      let user = data.user;

      // The live email doesn't change until the new address is confirmed.
      if (emailChanged) {
        const eres = await authenticatedFetch(`${API}/api/user/change-email/`, {
          method: "POST",
          body: JSON.stringify({ email: nextEmail }),
        });
        if (!eres.ok) {
          setCurrentUser(user);
          localStorage.setItem("user", JSON.stringify(user));
          setError(await eres.json());
          return;
        }
        const ed = await eres.json();
        user = { ...user, pending_email: ed.pending_email };
        onEmailPending(ed.pending_email);
      }
      setCurrentUser(user);
      localStorage.setItem("user", JSON.stringify(user));
      setSaved(true);
    } catch {
      setError({ non_field_errors: ["Something went wrong. Try again."] });
    } finally {
      setSaving(false);
    }
  };

  const help = (key, fallback) => {
    const msg = firstError(error, key);
    return msg
      ? <p className="m-0 mt-1 text-[13px] text-exam">{msg}</p>
      : fallback ? <p className="m-0 mt-1 text-[13px] text-ink-60">{fallback}</p> : null;
  };

  return (
    <Card title="Account" id="pf-account">
      <form noValidate onSubmit={save} className="flex flex-col gap-4">
        <div className="flex items-center gap-4">
          <ProfileAvatar
            profilePictureUrl={preview || currentUser.profile_picture_url}
            name={(currentUser.username || "?")[0].toUpperCase()}
            bg={T.sand}
            fg={T.cobalt}
            size={56}
          />
          <label className={btnClass("outline", "cursor-pointer")}>
            {currentUser.profile_picture_url || preview ? "Change picture" : "Add a picture"}
            <input type="file" accept="image/*" onChange={pickPicture} className="sr-only" />
          </label>
        </div>
        {help("profile_picture")}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="pf-username">Username</FieldLabel>
            <input id="pf-username" value={form.username} onChange={set("username")} autoComplete="username" className={fieldClass()} />
            {help("username")}
          </div>
          <div>
            <FieldLabel htmlFor="pf-email">Email</FieldLabel>
            <input id="pf-email" type="email" value={form.email} onChange={set("email")} autoComplete="email" className={fieldClass()} />
            {help("email", currentUser.pending_email
              ? `Waiting on ${currentUser.pending_email} — open the link we sent.`
              : "Changing it needs a quick check by email.")}
          </div>
          <div>
            <FieldLabel htmlFor="pf-uni">University</FieldLabel>
            <input id="pf-uni" value={form.university} onChange={set("university")} className={fieldClass()} />
          </div>
          <div>
            <FieldLabel htmlFor="pf-major">Program</FieldLabel>
            <input id="pf-major" value={form.major} onChange={set("major")} className={fieldClass()} />
          </div>
          <div>
            <FieldLabel htmlFor="pf-grad">Graduation year</FieldLabel>
            <input id="pf-grad" inputMode="numeric" value={form.grad_year} onChange={set("grad_year")} placeholder="2027" className={fieldClass("font-mono")} />
            {help("grad_year")}
          </div>
        </div>
        {firstError(error, "non_field_errors") && <p role="alert" className="m-0 text-[15px] text-exam">{firstError(error, "non_field_errors")}</p>}
        <div className="flex items-center gap-3">
          <button type="submit" disabled={!dirty || saving} className={btnClass("primary")}>
            {saving ? "Saving…" : "Save"}
          </button>
          {saved && !dirty && <span role="status" className="text-[15px] text-due">Saved</span>}
        </div>
      </form>
    </Card>
  );
}

export const Profile = ({ currentUser, setCurrentUser, events = [], onLogout }) => {
  const navigate = useNavigate();
  const wide = useBreakpoint("md");
  const [allCourses, setAllCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  // Set after a successful email-change request — the change isn't applied
  // until the user confirms via the link, so say so.
  const [emailNotice, setEmailNotice] = useState(null);
  // Lives here, not in AccountCard: a save changes the user, which remounts it.
  const [accountSaved, setAccountSaved] = useState(false);
  const [courseFilter, setCourseFilter] = useState("all");
  const [calendarCourse, setCalendarCourse] = useState(null);
  const [blocks, setBlocks] = useState([]);
  const [blocksLoading, setBlocksLoading] = useState(false);
  const [unblockingId, setUnblockingId] = useState(null);

  // One settings section open at a time keeps the page calm.
  const [openSection, setOpenSection] = useState(null);
  const toggleSection = (k) => setOpenSection((cur) => (cur === k ? null : k));

  // Notification preferences — single row per user, auto-created server-side.
  const [prefs, setPrefs] = useState(null);
  const [prefsBusy, setPrefsBusy] = useState(false);

  // Snap groups + friend list (for the create-group multi-select).
  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(false);
  const [friends, setFriends] = useState([]);
  const [friendsExpanded, setFriendsExpanded] = useState(false);
  const [friendBusyId, setFriendBusyId] = useState(null);
  const [detailFriend, setDetailFriend] = useState(null);
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupMembers, setNewGroupMembers] = useState(new Set());
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [editingGroupName, setEditingGroupName] = useState("");

  // Invite: personal QR + link. The code lives on currentUser (UserSerializer);
  // the QR PNG is rendered server-side and fetched as a blob on first open.
  const [qrUrl, setQrUrl] = useState(null);
  const [copied, setCopied] = useState(false);
  const inviteLink = currentUser?.invite_code ? `${window.location.origin}/invite/${currentUser.invite_code}` : null;

  const fetchBlocks = useCallback(async () => {
    setBlocksLoading(true);
    try {
      const res = await authenticatedFetch(`${API}/api/blocks/`);
      if (res.ok) setBlocks((await res.json()).blocks || []);
    } finally {
      setBlocksLoading(false);
    }
  }, []);
  useEffect(() => { fetchBlocks(); }, [fetchBlocks]);

  useEffect(() => {
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/notifications/preferences/`);
        if (res.ok) setPrefs(await res.json());
      } catch (err) { console.error("Failed to fetch prefs", err); }
    })();
  }, []);

  const patchPrefs = async (patch) => {
    if (!prefs) return;
    // Optimistic — flip the switch immediately, revert on server error.
    const prev = prefs;
    setPrefs({ ...prefs, ...patch });
    setPrefsBusy(true);
    try {
      const res = await authenticatedFetch(`${API}/api/notifications/preferences/`, { method: "PATCH", body: JSON.stringify(patch) });
      if (res.ok) setPrefs(await res.json());
      else setPrefs(prev);
    } catch {
      setPrefs(prev);
    } finally {
      setPrefsBusy(false);
    }
  };

  // ── Snap groups + friend list ────────────────────────────────────────────
  const fetchGroups = useCallback(async () => {
    setGroupsLoading(true);
    try {
      const res = await authenticatedFetch(`${API}/api/snap-groups/`);
      if (res.ok) setGroups((await res.json()).groups || []);
    } finally {
      setGroupsLoading(false);
    }
  }, []);
  useEffect(() => { fetchGroups(); }, [fetchGroups]);

  useEffect(() => {
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/friends/`);
        if (res.ok) setFriends(((await res.json()) || []).map((row) => row.friend_details).filter(Boolean));
      } catch (err) { console.error("Failed to fetch friends", err); }
    })();
  }, []);

  const toggleNewGroupMember = (id) => {
    setNewGroupMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleCreateGroup = async () => {
    const name = newGroupName.trim();
    if (!name) return;
    setCreatingGroup(true);
    try {
      const res = await authenticatedFetch(`${API}/api/snap-groups/`, {
        method: "POST",
        body: JSON.stringify({ name, member_ids: Array.from(newGroupMembers) }),
      });
      if (res.ok) {
        const newGroup = await res.json();
        setGroups((prev) => [newGroup, ...prev]);
        setNewGroupName("");
        setNewGroupMembers(new Set());
        setShowNewGroup(false);
      }
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleRenameGroup = async (groupId) => {
    const name = editingGroupName.trim();
    if (!name) return;
    try {
      const res = await authenticatedFetch(`${API}/api/snap-groups/${groupId}/`, { method: "PATCH", body: JSON.stringify({ name }) });
      if (res.ok) {
        const updated = await res.json();
        setGroups((prev) => prev.map((g) => (g.id === groupId ? updated : g)));
        setEditingGroupId(null);
        setEditingGroupName("");
      }
    } catch (err) { console.error(err); }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm("Delete this group?")) return;
    try {
      const res = await authenticatedFetch(`${API}/api/snap-groups/${groupId}/`, { method: "DELETE" });
      if (res.ok) setGroups((prev) => prev.filter((g) => g.id !== groupId));
    } catch (err) { console.error(err); }
  };

  const handleToggleMember = async (group, friendId) => {
    const isMember = group.members.some((m) => m.id === friendId);
    try {
      const res = await authenticatedFetch(
        `${API}/api/snap-groups/${group.id}/members/${isMember ? friendId + "/" : ""}`,
        isMember ? { method: "DELETE" } : { method: "POST", body: JSON.stringify({ user_id: friendId }) },
      );
      if (res.ok) {
        if (isMember) {
          setGroups((prev) => prev.map((g) => (g.id === group.id
            ? { ...g, members: g.members.filter((m) => m.id !== friendId), member_count: g.member_count - 1 }
            : g)));
        } else {
          const updated = await res.json();
          setGroups((prev) => prev.map((g) => (g.id === group.id ? updated : g)));
        }
      }
    } catch (err) { console.error(err); }
  };

  // ── Friends: chat / unfriend / block ──────────────────────────────────────
  // Create-or-get a DM with this friend and route to it (mirrors the feed).
  const handleOpenChat = async (friend) => {
    if (!friend?.id || friendBusyId) return;
    setFriendBusyId(friend.id);
    try {
      const res = await authenticatedFetch(`${API}/api/chats/`, { method: "POST", body: JSON.stringify({ friend_id: friend.id }) });
      if (res.ok) navigate(`/chat/${(await res.json()).id}`);
    } catch (err) { console.error("Failed to open chat", err); }
    finally { setFriendBusyId(null); }
  };

  const dropFriendLocally = (userId) => {
    setFriends((prev) => prev.filter((f) => f.id !== userId));
    // Also drop them from any group member chips we're holding locally.
    setGroups((prev) => prev.map((g) => (g.members?.some((m) => m.id === userId)
      ? { ...g, members: g.members.filter((m) => m.id !== userId), member_count: Math.max(0, (g.member_count || 0) - 1) }
      : g)));
    setDetailFriend((prev) => (prev?.id === userId ? null : prev));
  };

  const handleUnfriend = async (friend) => {
    if (!friend?.id || friendBusyId) return;
    if (!window.confirm(`Remove ${friend.username} from your friends?`)) return;
    setFriendBusyId(friend.id);
    try {
      const res = await authenticatedFetch(`${API}/api/friends/${friend.id}/`, { method: "DELETE" });
      if (res.ok) dropFriendLocally(friend.id);
    } catch (err) { console.error("Failed to unfriend", err); }
    finally { setFriendBusyId(null); }
  };

  const handleBlockFriend = async (friend) => {
    if (!friend?.id || friendBusyId) return;
    if (!window.confirm(`Block ${friend.username}? This also removes them as a friend.`)) return;
    setFriendBusyId(friend.id);
    try {
      const res = await authenticatedFetch(`${API}/api/blocks/`, { method: "POST", body: JSON.stringify({ user_id: friend.id }) });
      if (res.ok) {
        const block = await res.json();
        dropFriendLocally(friend.id);
        setBlocks((prev) => (prev.some((b) => b.id === block.id) ? prev : [block, ...prev]));
      }
    } catch (err) { console.error("Failed to block friend", err); }
    finally { setFriendBusyId(null); }
  };

  const handleUnblock = async (blockId) => {
    setUnblockingId(blockId);
    try {
      const res = await authenticatedFetch(`${API}/api/blocks/${blockId}/`, { method: "DELETE" });
      if (res.ok) setBlocks((prev) => prev.filter((b) => b.id !== blockId));
    } finally {
      setUnblockingId(null);
    }
  };

  // ── Invite: backfill the code for stale sessions that predate invite_code ──
  useEffect(() => {
    if (openSection !== "invite" || currentUser?.invite_code) return;
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/user/`);
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            setCurrentUser(data.user);
            localStorage.setItem("user", JSON.stringify(data.user));
          }
        }
      } catch (err) { console.error("Failed to refresh user for invite code", err); }
    })();
  }, [openSection, currentUser?.invite_code, setCurrentUser]);

  // ── Invite: lazily load the server-rendered QR PNG once the section opens ──
  // Guarded on qrUrl and keyed only on openSection: putting fetch state in the
  // deps would re-run the effect, cancel the in-flight fetch, and leave qrUrl
  // null forever.
  useEffect(() => {
    if (openSection !== "invite" || qrUrl) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(`${API}/api/invite/qr/`);
        if (res.ok) {
          const blob = await res.blob();
          if (!cancelled) setQrUrl(URL.createObjectURL(blob));
        }
      } catch (err) { console.error("Failed to load invite QR", err); }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openSection]);

  // Release the object URL when the QR is replaced / the page unmounts.
  useEffect(() => () => { if (qrUrl) URL.revokeObjectURL(qrUrl); }, [qrUrl]);

  const handleCopyInvite = async () => {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) { console.error("copy failed", err); }
  };

  const inviteText = `Add me on Timetify (${currentUser?.username}) so we can see when we're both free:`;
  const handleShareInvite = async () => {
    if (!inviteLink || !navigator.share) return;
    try {
      await navigator.share({ title: "Join me on Timetify", text: inviteText, url: inviteLink });
    } catch { /* user dismissed the share sheet — nothing to do */ }
  };

  useEffect(() => {
    (async () => {
      setLoadingCourses(true);
      try {
        const res = await authenticatedFetch(`${API}/api/courses/`);
        if (res.ok) setAllCourses(await res.json());
      } catch (err) {
        console.error("Failed to fetch all courses", err);
      } finally {
        setLoadingCourses(false);
      }
    })();
  }, []);

  const topCourses = useMemo(() => allCourses.filter((c) => !c.parent_course).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)), [allCourses]);
  const colors = useMemo(() => courseColorMap(allCourses), [allCourses]);

  if (!currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse space-y-4 w-full max-w-md">
          <div className="h-8 bg-ink-8 rounded-full w-3/4" />
          <div className="h-6 bg-ink-8 rounded-full" />
          <div className="h-6 bg-ink-8 rounded-full w-5/6" />
        </div>
      </div>
    );
  }

  // A course is past once its last day is behind us (calendar dates, so no
  // time-zone shift).
  const today = todayIso();
  const shownCourses = courseFilter === "past" ? topCourses.filter((c) => c.end_date && c.end_date < today) : topCourses;
  // This week's events I'm in (mine, or invites I accepted).
  const eventCount = new Set(
    events.filter((e) => !e.is_redacted && (e.is_mine || e.my_invite_status === "ACCEPTED")).map((e) => e.id)
  ).size;
  const school = [currentUser.university, currentUser.major].filter(Boolean).join(" · ");

  const identity = (
    <section aria-label="You" className="bg-white rounded-3xl shadow-float p-6 flex flex-col items-center text-center gap-4">
      <ProfileAvatar
        profilePictureUrl={currentUser.profile_picture_url}
        name={(currentUser.username || "?")[0].toUpperCase()}
        bg={T.sand}
        fg={T.cobalt}
        size={wide ? 112 : 96}
      />
      <div className="flex flex-col gap-1 min-w-0 max-w-full">
        <h1 className="t-display m-0 text-[32px] md:text-[40px] leading-none break-words">{currentUser.username}</h1>
        {school && <p className="m-0 text-[15px] text-ink-60">{school}</p>}
        {currentUser.grad_year && <p className="m-0 text-[15px] text-ink-60">Class of {currentUser.grad_year}</p>}
      </div>
      <div className="w-full grid grid-cols-3 pt-4 border-t border-ink-15">
        <Stat first value={topCourses.length} label={topCourses.length === 1 ? "Class" : "Classes"} />
        <Stat value={friends.length} label={friends.length === 1 ? "Friend" : "Friends"} />
        <Stat value={eventCount} label="Events this week" />
      </div>
    </section>
  );

  const settings = (
    <div className="flex flex-col gap-3">
      <Disclosure title="Notifications" hint="Snaps, live classes, quiet hours" open={openSection === "notifications"} onToggle={() => toggleSection("notifications")}>
        {!prefs ? (
          <div className="space-y-3">
            <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
            <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
          </div>
        ) : (
          <div className="divide-y divide-ink-15">
            <NotiRow title="Snaps from friends" hint="When a friend posts a snap" checked={prefs.snaps_from_friends} onChange={(v) => patchPrefs({ snaps_from_friends: v })} busy={prefsBusy} />
            <NotiRow title="Class is live" hint="When 3 or more friends are in a class you're in" checked={prefs.class_is_live} onChange={(v) => patchPrefs({ class_is_live: v })} busy={prefsBusy} />
            <NotiRow title="Weekly recap" hint="Every Sunday, your week in numbers" checked={prefs.weekly_recap} onChange={(v) => patchPrefs({ weekly_recap: v })} busy={prefsBusy} />
            <div className="py-3 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-4">
                <span className="min-w-0 flex flex-col">
                  <span className="text-[15px] font-semibold">Quiet hours</span>
                  <span className="text-[13px] text-ink-60">
                    {prefs.quiet_hours_enabled
                      ? <>No pings <span className="font-mono">{hm(prefs.quiet_hours_start)}–{hm(prefs.quiet_hours_end)}</span>, except direct replies</>
                      : "Off"}
                  </span>
                </span>
                <Toggle checked={prefs.quiet_hours_enabled} onChange={(v) => patchPrefs({ quiet_hours_enabled: v })} disabled={prefsBusy} ariaLabel="Quiet hours" />
              </div>
              {prefs.quiet_hours_enabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="pf-qh-from">From</FieldLabel>
                    <input id="pf-qh-from" type="time" value={hm(prefs.quiet_hours_start) || "22:00"} onChange={(e) => patchPrefs({ quiet_hours_start: `${e.target.value}:00` })} className={fieldClass("font-mono")} />
                  </div>
                  <div>
                    <FieldLabel htmlFor="pf-qh-to">To</FieldLabel>
                    <input id="pf-qh-to" type="time" value={hm(prefs.quiet_hours_end) || "08:00"} onChange={(e) => patchPrefs({ quiet_hours_end: `${e.target.value}:00` })} className={fieldClass("font-mono")} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </Disclosure>

      <Disclosure title="Snap groups" hint="Share snaps with a saved group" open={openSection === "groups"} onToggle={() => toggleSection("groups")}>
        {groupsLoading ? (
          <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
        ) : (
          <div className="flex flex-col gap-3">
            {/* Chat-linked groups: read-only here, managed inside the chat. */}
            {groups.filter((g) => g.chat_room_id).map((g) => (
              <div key={g.id} className="bg-paper rounded-2xl p-4 flex items-center justify-between gap-3">
                <span className="min-w-0 flex flex-col">
                  <span className="text-[15px] font-semibold truncate">{g.name}</span>
                  <span className="text-[13px] text-ink-60">{g.member_count} {g.member_count === 1 ? "member" : "members"} · from a group chat</span>
                </span>
                <button type="button" onClick={() => navigate(`/chat/${g.chat_room_id}`)} className={btnClass("quiet", "shrink-0")}>Open chat</button>
              </div>
            ))}

            {/* Standalone groups: rename, delete, pick members. */}
            {groups.filter((g) => !g.chat_room_id).map((g) => (
              <div key={g.id} className="bg-paper rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  {editingGroupId === g.id ? (
                    <input
                      value={editingGroupName}
                      onChange={(e) => setEditingGroupName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleRenameGroup(g.id)}
                      aria-label="Group name"
                      autoFocus
                      className={fieldClass("max-w-[240px]")}
                    />
                  ) : (
                    <span className="min-w-0 flex flex-col">
                      <span className="text-[15px] font-semibold truncate">{g.name}</span>
                      <span className="text-[13px] text-ink-60">{g.member_count} {g.member_count === 1 ? "member" : "members"}</span>
                    </span>
                  )}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {editingGroupId === g.id ? (
                      <>
                        <button type="button" onClick={() => handleRenameGroup(g.id)} className={btnClass("primary", "!px-4")}>Save</button>
                        <button type="button" onClick={() => { setEditingGroupId(null); setEditingGroupName(""); }} className={btnClass("quiet", "!px-4")}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => { setEditingGroupId(g.id); setEditingGroupName(g.name); }} aria-label={`Rename ${g.name}`} className="w-11 h-11 rounded-full inline-flex items-center justify-center hover:bg-ink-8"><Icon name="edit" size={18} color={T.ink60} /></button>
                        <button type="button" onClick={() => handleDeleteGroup(g.id)} aria-label={`Delete ${g.name}`} className="w-11 h-11 rounded-full inline-flex items-center justify-center hover:bg-ink-8"><Icon name="trash" size={18} color={T.ink60} /></button>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {friends.map((f) => (
                    <PickPill key={f.id} on={g.members.some((m) => m.id === f.id)} onClick={() => handleToggleMember(g, f.id)}>{f.username}</PickPill>
                  ))}
                  {friends.length === 0 && <p className="m-0 text-[13px] text-ink-60">Add some friends first.</p>}
                </div>
              </div>
            ))}

            {groups.length === 0 && !showNewGroup && (
              <p className="m-0 text-[15px] text-ink-60">No snap groups yet. Make one here, or start a group chat from the Feed.</p>
            )}

            {showNewGroup ? (
              <div className="bg-paper rounded-2xl p-4 flex flex-col gap-3">
                <div>
                  <FieldLabel htmlFor="pf-newgroup">Group name</FieldLabel>
                  <input id="pf-newgroup" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Study buddies" maxLength={50} className={fieldClass()} />
                </div>
                {friends.length === 0 ? (
                  <p className="m-0 text-[13px] text-ink-60">Add some friends first.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-semibold">Members ({newGroupMembers.size})</span>
                    <div className="flex flex-wrap gap-1.5">
                      {friends.map((f) => (
                        <PickPill key={f.id} on={newGroupMembers.has(f.id)} onClick={() => toggleNewGroupMember(f.id)}>{f.username}</PickPill>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={handleCreateGroup} disabled={creatingGroup || !newGroupName.trim()} className={btnClass("primary")}>
                    {creatingGroup ? "Creating…" : "Create group"}
                  </button>
                  <button type="button" onClick={() => { setShowNewGroup(false); setNewGroupName(""); setNewGroupMembers(new Set()); }} className={btnClass("quiet")}>Cancel</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setShowNewGroup(true)} className="w-full min-h-[48px] rounded-full border-[1.5px] border-dashed border-ink-15 text-[15px] font-semibold text-cobalt hover:bg-paper">
                New snap group
              </button>
            )}
          </div>
        )}
      </Disclosure>

      <Disclosure title="Invite friends" hint="A QR code and a link. You're friends as soon as they join." open={openSection === "invite"} onToggle={() => toggleSection("invite")}>
        <div className="flex flex-col items-center gap-4">
          <div className="w-44 h-44 rounded-2xl border border-ink-15 bg-white flex items-center justify-center overflow-hidden">
            {qrUrl ? <img src={qrUrl} alt="Your invite QR code" className="w-full h-full object-contain" /> : <div className="w-full h-full bg-ink-8 animate-pulse" />}
          </div>
          <p className="m-0 text-[15px] text-ink-60 text-center max-w-xs">Friends scan this to sign up, and you're connected the moment they join.</p>
          <div className="w-full flex items-center gap-2">
            <input readOnly value={inviteLink || "…"} onFocus={(e) => e.target.select()} aria-label="Invite link" className={fieldClass("flex-1 min-w-0 bg-paper font-mono text-sm text-ink-60")} />
            <button type="button" onClick={handleCopyInvite} disabled={!inviteLink} className={btnClass(copied ? "outline" : "ink", "shrink-0")}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="w-full flex flex-wrap gap-2">
            {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
              <button type="button" onClick={handleShareInvite} disabled={!inviteLink} className={btnClass("primary", "flex-1 min-w-[120px]")}>Share</button>
            )}
            <a
              href={inviteLink ? `mailto:?subject=${encodeURIComponent("Join me on Timetify")}&body=${encodeURIComponent(`${inviteText}\n\n${inviteLink}`)}` : undefined}
              className={btnClass("outline", "flex-1 min-w-[120px]")}
            >
              Email
            </a>
          </div>
          <p className="m-0 text-[13px] text-ink-60 text-center">You can also paste the link into an Instagram or Snapchat message.</p>
        </div>
      </Disclosure>

      {/* Advanced, and last on purpose. */}
      <Disclosure title="Connect an AI agent" hint="Advanced: let your own AI assistant read your schedule" open={openSection === "agent"} onToggle={() => toggleSection("agent")}>
        <AgentAccessSection />
      </Disclosure>
    </div>
  );

  const friendsCard = (
    <Card title="Friends" id="pf-friends" aside={friends.length > 0 && <span className="text-[13px] text-ink-60">{friends.length}</span>}>
      {friends.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">No friends yet. Invite people above, or search for them from the Feed.</p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {(friendsExpanded ? friends : friends.slice(0, 5)).map((f) => {
            const busy = friendBusyId === f.id;
            return (
              <li key={f.id} className="flex items-center justify-between gap-2 min-h-[56px] pl-1.5 pr-1.5 py-1.5 rounded-full bg-paper">
                <span className="flex items-center gap-3 min-w-0">
                  <ProfileAvatar profilePictureUrl={f.profile_picture_url} name={(f.username || "?")[0].toUpperCase()} size={40} />
                  <span className="min-w-0 flex flex-col">
                    <span className="text-[15px] font-semibold truncate">{f.username}</span>
                    {f.university && <span className="text-[13px] text-ink-60 truncate">{f.university}</span>}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <button type="button" onClick={() => handleOpenChat(f)} disabled={busy} aria-label={`Chat with ${f.username}`} className={btnClass("ink", "!px-4")}>
                    <Icon name="msg" size={16} stroke={2} /> <span className="hidden sm:inline">Chat</span>
                  </button>
                  <button type="button" onClick={() => setDetailFriend(f)} disabled={busy} className={btnClass("quiet", "!px-4")}>
                    {busy ? "…" : "Details"}
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {friends.length > 5 && (
        <button type="button" onClick={() => setFriendsExpanded((v) => !v)} className="self-start min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
          {friendsExpanded ? "Show fewer" : `Show all ${friends.length}`}
        </button>
      )}
    </Card>
  );

  const coursesCard = (
    <Card
      title="Your courses"
      id="pf-courses"
      aside={
        <div role="group" aria-label="Which courses" className="flex gap-0.5 p-[3px] rounded-full bg-chip">
          {[["all", "All"], ["past", "Past"]].map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={courseFilter === k}
              onClick={() => setCourseFilter(k)}
              className={`min-h-[36px] px-3.5 rounded-full text-sm font-semibold ${courseFilter === k ? "bg-white text-ink shadow-float" : "text-ink-60 hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      }
    >
      {loadingCourses ? (
        <div className="space-y-3">
          <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
          <div className="h-12 bg-ink-8 animate-pulse rounded-xl" />
        </div>
      ) : shownCourses.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">{courseFilter === "past" ? "No finished courses yet." : "No courses yet."}</p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {shownCourses.map((course) => (
            <li key={course.id} className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-paper">
              <span className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl shrink-0" style={{ background: colors[baseCode(course)] || T.chip }} aria-hidden="true" />
                <span className="min-w-0 flex flex-col">
                  <span className="text-[15px] font-semibold truncate">{[course.course_id, course.course_name].filter(Boolean).join(" · ")}</span>
                  <span className="text-[13px] text-ink-60">{fmtDay(course.start_date)} – {fmtDay(course.end_date)}</span>
                </span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <button type="button" onClick={() => setCalendarCourse(course)} aria-label={`Export ${course.course_id} to calendar`} className="w-11 h-11 rounded-full bg-white shadow-float inline-flex items-center justify-center hover:bg-paper">
                  <Icon name="calendar" size={18} stroke={2} />
                </button>
                <Link to={`/class/${encodeURIComponent(course.course_id)}`} className={btnClass("quiet", "!px-4")}>Open</Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );

  const blockedCard = (
    <Card title="Blocked" id="pf-blocked">
      {blocksLoading ? (
        <div className="h-10 bg-ink-8 animate-pulse rounded-xl" />
      ) : blocks.length === 0 ? (
        <p className="m-0 text-[15px] text-ink-60">You haven't blocked anyone.</p>
      ) : (
        <>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 min-h-[56px] pl-1.5 pr-1.5 py-1.5 rounded-full bg-paper">
                <span className="flex items-center gap-3 min-w-0">
                  <ProfileAvatar profilePictureUrl={b.blocked_profile_picture_url} name={(b.blocked_username || "?")[0].toUpperCase()} bg={T.chip} fg={T.ink} size={40} />
                  <span className="min-w-0 flex flex-col">
                    <span className="text-[15px] font-semibold truncate">{b.blocked_username}</span>
                    <span className="text-[13px] text-ink-60">{b.reason === "appeal_auto" ? "Blocked automatically after an appeal" : "Blocked by you"}</span>
                  </span>
                </span>
                <button type="button" onClick={() => handleUnblock(b.id)} disabled={unblockingId === b.id} className={btnClass("quiet", "!px-4 shrink-0")}>
                  {unblockingId === b.id ? "…" : "Unblock"}
                </button>
              </li>
            ))}
          </ul>
          <p className="m-0 text-[13px] text-ink-60">Unblocking only lifts your side. If they blocked you too, they'd have to unblock you as well.</p>
        </>
      )}
    </Card>
  );

  const moreCard = (
    <Card title="More from Timetify" id="pf-more" className="md:hidden !gap-0 !pb-2">
      <ul className="m-0 p-0 list-none">
        {[
          { to: "/about", label: "About" },
          { to: "/blog", label: "Blog" },
          { to: "/help", label: "Help" },
          { to: "/community", label: "Community guidelines" },
          { to: "/terms", label: "Terms" },
          { to: "/privacy", label: "Privacy" },
          { href: "https://github.com/Her304/timetify-gcp", label: "GitHub" },
        ].map((item, i, arr) => {
          const cls = `min-h-[52px] flex items-center justify-between text-[15px] text-ink hover:text-cobalt ${i < arr.length - 1 ? "border-b border-ink-15" : ""}`;
          const content = <>{item.label}<Icon name="chevR" size={18} color={T.ink60} stroke={2} /></>;
          return (
            <li key={item.label}>
              {item.href ? <a href={item.href} className={cls}>{content}</a> : <Link to={item.to} className={cls}>{content}</Link>}
            </li>
          );
        })}
      </ul>
    </Card>
  );

  return (
    <div className="max-w-[1180px] mx-auto w-full flex flex-col gap-5 pb-28 md:pb-12">
      {emailNotice && (
        <p role="status" className="m-0 px-4 py-3 rounded-2xl bg-cobalt-light text-[15px] text-ink">
          We sent a link to <strong>{emailNotice}</strong>. Open it to finish changing your email.
        </p>
      )}

      <div className="flex flex-wrap gap-5 items-start">
        <div className="flex-[1_1_320px] min-w-0 flex flex-col gap-5 md:sticky md:top-4">
          {identity}
          {wide && onLogout && (
            <button type="button" onClick={onLogout} className={btnClass("outline", "w-full")}>
              <Icon name="logout" size={18} stroke={2} /> Log out
            </button>
          )}
        </div>
        <div className="flex-[2_1_520px] min-w-0 flex flex-col gap-5">
          <AccountCard
            key={`${currentUser.id}|${currentUser.username}|${currentUser.email}|${currentUser.profile_picture_url || ""}`}
            currentUser={currentUser}
            setCurrentUser={setCurrentUser}
            onEmailPending={setEmailNotice}
            saved={accountSaved}
            setSaved={setAccountSaved}
          />
          {settings}
          {friendsCard}
          {coursesCard}
          {blockedCard}
          {moreCard}
          {/* Log out lives here on phones; the header doesn't have it. */}
          {!wide && onLogout && (
            <button type="button" onClick={onLogout} className={btnClass("outline", "w-full")}>
              <Icon name="logout" size={18} stroke={2} /> Log out
            </button>
          )}
        </div>
      </div>

      {detailFriend && (
        <FriendDetailsModal
          friend={detailFriend}
          busy={friendBusyId === detailFriend.id}
          onClose={() => setDetailFriend(null)}
          onUnfriend={handleUnfriend}
          onBlock={handleBlockFriend}
        />
      )}
      {calendarCourse && <CourseCalendarExportModal course={calendarCourse} onClose={() => setCalendarCourse(null)} />}
    </div>
  );
};

export default Profile;
