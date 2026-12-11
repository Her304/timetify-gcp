import { T } from "@/components/shared/brand";

export const timeAgo = (iso) => {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d} days ago`;
};

// Friends are always the friend coral (ink text on it), never hashed.
export const colorForUser = () => T.friend;

export const todayLabel = () => {
  const d = new Date();
  return d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
};

export const minutesSince = (iso) =>
  Math.floor((Date.now() - new Date(iso).getTime()) / 60000);

export const isLiveSnap = (iso) => minutesSince(iso) < 30;

export const seededShuffle = (arr, seed) => {
  const a = [...arr];
  let s = Math.floor(seed * 4294967296) >>> 0;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const toMins = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
