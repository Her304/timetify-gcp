import { useEffect, useMemo, useState } from "react";
import { T, ProfileAvatar, Icon } from "@/components/shared/brand";
import Sheet, { CloseButton } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

const NAME_MAX = 80;

export default function GroupInfoModal({
  room,
  friendsList = [],
  currentUserId,
  onClose,
  onUpdated,
  onLeft,
  onFindTime,
}) {
  const [name, setName] = useState(room?.name || "");
  const [editing, setEditing] = useState(false);
  const [members, setMembers] = useState(room?.members || []);
  const [isAdmin, setIsAdmin] = useState(!!room?.is_admin);
  const [addOpen, setAddOpen] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setName(room?.name || "");
    setMembers(room?.members || []);
    setIsAdmin(!!room?.is_admin);
  }, [room]);

  const memberIds = useMemo(() => new Set(members.map((m) => m.id)), [members]);
  const addableFriends = useMemo(() => {
    const arr = friendsList.map((f) => f.friend_details).filter(Boolean);
    return arr.filter((f) => !memberIds.has(f.id));
  }, [friendsList, memberIds]);

  const saveName = async () => {
    const next = name.trim();
    if (!next || next === room.name) {
      setEditing(false);
      setName(room.name || "");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/chats/groups/${room.id}/`,
        { method: "PATCH", body: JSON.stringify({ name: next }) }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Couldn't rename the group.");
        setBusy(false);
        return;
      }
      setMembers(data.members || []);
      setIsAdmin(!!data.is_admin);
      setEditing(false);
      onUpdated && onUpdated(data);
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const addMember = async (uid) => {
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/chats/groups/${room.id}/members/`,
        { method: "POST", body: JSON.stringify({ user_id: uid }) }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || "Couldn't add them. Try again.");
        setBusy(false);
        return;
      }
      setMembers(data.members || []);
      onUpdated && onUpdated(data);
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeMember = async (uid) => {
    if (!window.confirm("Remove this person from the group?")) return;
    setBusy(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/chats/groups/${room.id}/members/${uid}/`,
        { method: "DELETE" }
      );
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        setError(data.detail || "Couldn't remove them. Try again.");
        setBusy(false);
        return;
      }
      // 204 → soft-deleted room (last member removed). Otherwise refresh.
      if (res.status === 204) {
        onLeft && onLeft();
        return;
      }
      const data = await res.json().catch(() => ({}));
      setMembers(data.members || []);
      onUpdated && onUpdated(data);
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const leaveGroup = async () => {
    if (!window.confirm("Leave this group?")) return;
    setBusy(true);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/chats/groups/${room.id}/members/${currentUserId}/`,
        { method: "DELETE" }
      );
      if (!res.ok && res.status !== 204) {
        const data = await res.json().catch(() => ({}));
        setError(data.detail || "Couldn't leave the group. Try again.");
        setBusy(false);
        return;
      }
      onLeft && onLeft();
    } catch {
      setError("Couldn't reach Timetify. Try again.");
      setBusy(false);
    }
  };

  if (!room) return null;

  const header = (
    <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-3">
      <div className="flex-1 min-w-0 flex flex-col gap-1">
        <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60">Group</span>
        {editing ? (
          <div className="flex gap-2">
            <input
              autoFocus
              aria-label="Group name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveName();
                if (e.key === "Escape") { e.stopPropagation(); setEditing(false); setName(room.name || ""); }
              }}
              className={fieldClass("flex-1")}
            />
            <button type="button" onClick={saveName} disabled={busy} className={btnClass("primary", "!px-4")}>Save</button>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="t-display m-0 text-2xl leading-tight truncate">{room.name}</h2>
            {isAdmin && (
              <button type="button" onClick={() => setEditing(true)} aria-label="Rename group" className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-60 hover:bg-ink-8 shrink-0">
                <Icon name="edit" size={16} stroke={2} />
              </button>
            )}
          </div>
        )}
      </div>
      <CloseButton onClick={onClose} />
    </div>
  );

  return (
    <Sheet label={room.name || "Group"} onClose={onClose} header={header}>
      <div className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="m-0 text-sm font-semibold">Members ({members.length})</h3>
            {isAdmin && !addOpen && addableFriends.length > 0 && (
              <button type="button" onClick={() => setAddOpen(true)} className="min-h-[40px] px-3 rounded-full text-[15px] font-semibold text-cobalt hover:bg-cobalt-light inline-flex items-center gap-1.5">
                <Icon name="plus" size={16} stroke={2.4} /> Add people
              </button>
            )}
          </div>
          <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
            {members.map((m) => {
              const me = m.id === currentUserId;
              return (
                <li key={m.id} className="flex items-center gap-2.5 min-h-[48px] pl-1.5 pr-1.5 rounded-full bg-white border border-ink-15">
                  <ProfileAvatar profilePictureUrl={m.profile_picture_url} name={m.username[0].toUpperCase()} size={36} bg={me ? T.cobalt : T.friend} fg={me ? T.sand : T.ink} />
                  <span className="text-[15px] flex-1 truncate">
                    {m.username}{me && <span className="text-ink-60"> (you)</span>}
                  </span>
                  {m.is_admin && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-chip text-ink-60">Admin</span>}
                  {isAdmin && !me && (
                    <button type="button" onClick={() => removeMember(m.id)} disabled={busy} aria-label={`Remove ${m.username}`} className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-60 hover:bg-exam-light hover:text-exam disabled:opacity-30">
                      <Icon name="x" size={16} stroke={2} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {addOpen && (
          <section className="flex flex-col gap-2 pt-3 border-t border-ink-15">
            <h3 className="m-0 text-sm font-semibold">Add friends</h3>
            {addableFriends.length === 0 ? (
              <p className="m-0 text-[15px] text-ink-60">Everyone's already in.</p>
            ) : (
              <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[220px] overflow-y-auto">
                {addableFriends.map((f) => (
                  <li key={f.id}>
                    <button type="button" onClick={() => addMember(f.id)} disabled={busy} className="w-full min-h-[44px] flex items-center gap-2 pl-1.5 pr-3 rounded-full bg-paper hover:bg-chip disabled:opacity-50 text-left">
                      <ProfileAvatar profilePictureUrl={f.profile_picture_url} name={f.username[0].toUpperCase()} size={32} />
                      <span className="text-[15px] truncate flex-1">{f.username}</span>
                      <Icon name="plus" size={16} stroke={2.4} color={T.cobalt} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => setAddOpen(false)} className="self-start min-h-[40px] text-[15px] font-semibold text-cobalt hover:text-ink">Done</button>
          </section>
        )}

        {error && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}

        <div className="flex flex-col gap-2 pt-1">
          {onFindTime && (
            <button type="button" onClick={onFindTime} disabled={busy} className="w-full min-h-[44px] rounded-full text-[15px] font-semibold bg-marigold text-ink inline-flex items-center justify-center gap-2 hover:bg-[#F5A800] disabled:opacity-40">
              <Icon name="clock" size={18} stroke={2} /> Find a time
            </button>
          )}
          <button type="button" onClick={leaveGroup} disabled={busy} className={btnClass("danger-outline", "w-full")}>Leave group</button>
        </div>
      </div>
    </Sheet>
  );
}
