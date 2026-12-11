import { useMemo, useState } from "react";
import { T, ProfileAvatar, Icon } from "@/components/shared/brand";
import Sheet, { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

const NAME_MAX = 80;
const MIN_MEMBERS = 2;

export default function GroupCreateModal({ friendsList = [], onClose, onCreated }) {
  const [name, setName] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [query, setQuery] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const friends = useMemo(
    () => friendsList.map((f) => f.friend_details).filter(Boolean),
    [friendsList]
  );

  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => f.username.toLowerCase().includes(q));
  }, [friends, query]);

  const toggle = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setError(null);
  };

  const canSubmit =
    name.trim().length > 0 &&
    selectedIds.size >= MIN_MEMBERS &&
    !submitting;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/chats/groups/`,
        {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            member_ids: Array.from(selectedIds),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.detail === "not_friends") setError("Some of the people you picked aren't your friends.");
        else if (data.detail === "blocked") setError("You can't add someone you've blocked.");
        else setError(data.detail || "Couldn't create the group. Try again.");
        setSubmitting(false);
        return;
      }
      onCreated && onCreated(data.id);
    } catch {
      setError("Couldn't reach Timetify. Try again.");
      setSubmitting(false);
    }
  };

  return (
    <Sheet title="New group chat" onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }} className="flex flex-col gap-4">
        <div>
          <FieldLabel htmlFor="gc-name">Name</FieldLabel>
          <input id="gc-name" value={name} onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))} placeholder="CS 201 study group" className={fieldClass()} />
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold">People ({selectedIds.size})</span>
            <span className="text-[13px] text-ink-60">Pick at least {MIN_MEMBERS}</span>
          </div>
          {friends.length > 6 && (
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search friends" aria-label="Search friends" className={fieldClass()} />
          )}
          {filteredFriends.length === 0 ? (
            <p className="m-0 text-[15px] text-ink-60 py-4 text-center">{friends.length === 0 ? "No friends yet." : "No one matches that."}</p>
          ) : (
            <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto">
              {filteredFriends.map((f) => {
                const on = selectedIds.has(f.id);
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(f.id)}
                      className={`w-full min-h-[48px] flex items-center gap-2.5 pl-1.5 pr-3 rounded-full text-left transition-colors ${on ? "bg-cobalt-light ring-2 ring-cobalt" : "bg-paper hover:bg-chip"}`}
                    >
                      <ProfileAvatar profilePictureUrl={f.profile_picture_url} name={f.username[0].toUpperCase()} size={36} />
                      <span className="flex-1 min-w-0 truncate text-[15px]">{f.username}</span>
                      {on && <Icon name="check" size={18} stroke={2.4} color={T.cobalt} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {error && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}
        <div className="flex gap-2.5">
          <button type="button" onClick={onClose} className={btnClass("outline")}>Cancel</button>
          <button type="submit" disabled={!canSubmit} className={btnClass("primary", "flex-1")}>
            {submitting ? "Creating…" : "Create group"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
