import { useState } from "react";
import { Icon, ProfileAvatar } from "@/components/shared/brand";
import { T } from "@/components/shared/tokens";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";
import { filterLabel, fromPicked, showsFriend, toggleFriend } from "./friend-filter";

const initial = (name) => (name || "?").slice(0, 1).toUpperCase();

// The three choices, in the same chip-track segmented look as Day/Week/Month.
function ShowingSwitch({ filter, onPick, onChoose, translucent }) {
  const options = [
    { key: "me", long: "Just me" },
    { key: "all", long: "All friends" },
    { key: "some", long: "Choose friends", short: "Choose" },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Whose events to show"
      className={`flex gap-0.5 p-[3px] rounded-full h-11 box-border ${translucent ? "bg-white/55" : "bg-chip"}`}
    >
      {options.map((o) => {
        const active = filter.mode === o.key;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.long}
            onClick={() => (o.key === "some" ? onChoose() : onPick(o.key))}
            className={`flex-1 min-w-0 px-3 rounded-full inline-flex items-center justify-center gap-1 text-[15px] whitespace-nowrap transition-colors ${
              active ? "bg-white text-ink font-bold shadow-float" : "text-ink-60 font-semibold hover:text-ink"
            }`}
          >
            {o.short ? (
              <>
                <span className="sm:hidden">{o.short}</span>
                <span className="hidden sm:inline">{o.long}</span>
              </>
            ) : o.long}
            {o.key === "some" && <Icon name="chevD" size={14} stroke={2.4} />}
          </button>
        );
      })}
    </div>
  );
}

// One friend as a tappable chip: coral avatar and name. On = white with a
// coral outline (the friend-class look); off = quiet and faded.
function FriendChip({ friend, on, onToggle }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? "Hide" : "Show"} ${friend.username}'s events`}
      onClick={onToggle}
      className={`shrink-0 min-h-[44px] pl-1.5 pr-3.5 rounded-full inline-flex items-center gap-2 text-[14px] font-semibold border-[1.5px] transition-colors ${
        on ? "bg-white text-ink border-friend shadow-float" : "bg-transparent text-ink-60 border-ink-15 hover:bg-white/60"
      }`}
    >
      <ProfileAvatar
        profilePictureUrl={friend.picture}
        name={initial(friend.username)}
        size={30}
        style={on ? undefined : { opacity: 0.45, filter: "grayscale(1)" }}
      />
      <span className="max-w-[9rem] truncate">{friend.username}</span>
    </button>
  );
}

// "Choose friends": a ticked list of every friend. Changes apply on Done.
function ChooseFriendsSheet({ friends, filter, onApply, onClose }) {
  const usernames = friends.map((f) => f.username);
  const [picked, setPicked] = useState(() => new Set(usernames.filter((u) => showsFriend(filter, u))));
  const flip = (u) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(u)) next.delete(u); else next.add(u);
    return next;
  });
  const allOn = picked.size === usernames.length;

  return (
    <Sheet
      title="Choose friends"
      eyebrow="Showing"
      size="sm"
      onClose={onClose}
      footer={(
        <div className="flex justify-end gap-2.5">
          <button type="button" className={btnClass("outline")} onClick={onClose}>Cancel</button>
          <button type="button" className={btnClass("primary")} onClick={() => onApply(fromPicked([...picked], usernames))}>
            Done
          </button>
        </div>
      )}
    >
      <div className="flex items-center justify-between gap-3 pb-2">
        <span className="text-[13px] text-ink-60">
          {picked.size === 0 ? "Only your own events" : `${picked.size} of ${usernames.length} shown`}
        </span>
        <button
          type="button"
          onClick={() => setPicked(new Set(allOn ? [] : usernames))}
          className="min-h-[44px] px-3 rounded-full text-[14px] font-semibold text-cobalt hover:bg-cobalt-light"
        >
          {allOn ? "Clear all" : "Select all"}
        </button>
      </div>
      <ul className="m-0 p-0 list-none bg-white rounded-3xl shadow-float overflow-hidden">
        {friends.map((f, i) => {
          const on = picked.has(f.username);
          return (
            <li key={f.username} className={i ? "border-t border-ink-15" : ""}>
              <label className="flex items-center gap-3 min-h-[56px] px-4 cursor-pointer hover:bg-paper">
                <ProfileAvatar profilePictureUrl={f.picture} name={initial(f.username)} size={34} />
                <span className="flex-1 min-w-0 text-base font-semibold truncate">{f.username}</span>
                <input type="checkbox" checked={on} onChange={() => flip(f.username)} className="sr-only peer" />
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-md inline-flex items-center justify-center border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-cobalt/40"
                  style={on ? { background: T.cobalt, borderColor: T.cobalt, color: "#fff" } : { background: "#fff", borderColor: T.ink15 }}
                >
                  {on && <Icon name="check" size={16} stroke={2.6} />}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/**
 * "Showing" — whose schedules the Day, Week and Month views lay over mine:
 * Just me, All friends, or a chosen few. A row of friend chips under it shows
 * or hides one friend with a tap. Renders nothing until I have a friend.
 *
 * friends: [{ username, picture }]
 */
export default function FriendFilter({ friends, filter, onChange, translucent = false, className = "" }) {
  const [choosing, setChoosing] = useState(false);
  if (!friends.length) return null;
  const usernames = friends.map((f) => f.username);

  return (
    <section aria-label="Showing" className={`flex flex-col gap-2.5 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="font-mono text-[11px] tracking-[0.06em] uppercase text-ink-60" aria-hidden="true">Showing</span>
        <div className="flex-1 min-w-[260px] max-w-[440px]">
          <ShowingSwitch
            filter={filter}
            translucent={translucent}
            onPick={(mode) => onChange({ mode, picked: [] })}
            onChoose={() => setChoosing(true)}
          />
        </div>
        <span className="sr-only" aria-live="polite">Showing {filterLabel(filter, usernames)}</span>
      </div>
      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Friends">
        {friends.map((f) => (
          <FriendChip
            key={f.username}
            friend={f}
            on={showsFriend(filter, f.username)}
            onToggle={() => onChange(toggleFriend(filter, f.username, usernames))}
          />
        ))}
      </div>
      {choosing && (
        <ChooseFriendsSheet
          friends={friends}
          filter={filter}
          onClose={() => setChoosing(false)}
          onApply={(next) => { onChange(next); setChoosing(false); }}
        />
      )}
    </section>
  );
}
