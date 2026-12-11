// Whose events the Schedule shows: just mine, all my friends', or a chosen few.
// Pure functions with no imports, so they run under `node --test` as they are.
//
// A filter is { mode, picked }:
//   mode   — "me" (just me) | "all" (every friend) | "some" (the friends in picked)
//   picked — friend usernames; only read when mode is "some"
//
// My own classes and events, and events I'm invited to, always show: the
// filter only decides which friends' schedules are laid over mine.

export const DEFAULT_FILTER = Object.freeze({ mode: "all", picked: [] });

const MODES = ["me", "all", "some"];

// Anything read back from storage goes through here, so a bad or old value
// falls back to the default instead of breaking the Schedule.
export function normaliseFilter(raw) {
  if (!raw || typeof raw !== "object" || !MODES.includes(raw.mode)) return DEFAULT_FILTER;
  const picked = Array.isArray(raw.picked)
    ? Array.from(new Set(raw.picked.filter((u) => typeof u === "string" && u)))
    : [];
  if (raw.mode === "some") return picked.length ? { mode: "some", picked } : { mode: "me", picked: [] };
  return { mode: raw.mode, picked: [] };
}

// Is this friend's schedule on screen?
export function showsFriend(filter, username) {
  if (filter.mode === "all") return true;
  if (filter.mode === "some") return filter.picked.includes(username);
  return false;
}

// From a set of picked friends to the simplest filter that means the same:
// nobody is "me", everybody is "all".
export function fromPicked(picked, friends) {
  const known = new Set(friends);
  const list = Array.from(new Set(picked)).filter((u) => known.has(u));
  if (!list.length) return { mode: "me", picked: [] };
  if (friends.length && list.length === known.size) return { mode: "all", picked: [] };
  return { mode: "some", picked: list };
}

// One tap on a friend's chip: show or hide just that friend.
export function toggleFriend(filter, username, friends) {
  const shown = friends.filter((u) => showsFriend(filter, u));
  const next = shown.includes(username) ? shown.filter((u) => u !== username) : [...shown, username];
  return fromPicked(next, friends);
}

// "Just me" · "All friends" · "Sam" · "Sam and Priya" · "3 friends"
export function filterLabel(filter, friends) {
  if (filter.mode === "me") return "Just me";
  if (filter.mode === "all") return "All friends";
  const shown = friends.filter((u) => filter.picked.includes(u));
  if (shown.length === 0) return "Just me";
  if (shown.length === 1) return shown[0];
  if (shown.length === 2) return `${shown[0]} and ${shown[1]}`;
  return `${shown.length} friends`;
}

// Remembered per account on this device, so Schedule opens the way it was left.
const storageKey = (userId) => `timetify.schedule.showing.${userId}`;

export function loadFilter(userId, storage = globalThis.localStorage) {
  if (userId == null || !storage) return DEFAULT_FILTER;
  try {
    return normaliseFilter(JSON.parse(storage.getItem(storageKey(userId))));
  } catch {
    return DEFAULT_FILTER;
  }
}

export function saveFilter(userId, filter, storage = globalThis.localStorage) {
  if (userId == null || !storage) return;
  try {
    storage.setItem(storageKey(userId), JSON.stringify(normaliseFilter(filter)));
  } catch {
    // Private browsing or a full quota: the choice just isn't remembered.
  }
}

// On log-out, like the other per-account bits in localStorage: the next person
// on this device shouldn't find a list of someone else's friends.
export function forgetFilters(storage = globalThis.localStorage) {
  if (!storage) return;
  try {
    for (let i = storage.length - 1; i >= 0; i -= 1) {
      const key = storage.key(i);
      if (key && key.startsWith("timetify.schedule.showing.")) storage.removeItem(key);
    }
  } catch {
    // Storage unavailable: nothing was saved either.
  }
}
