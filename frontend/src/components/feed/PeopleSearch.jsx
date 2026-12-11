import { useEffect, useMemo, useState } from "react";
import { T, ProfileAvatar, Icon } from "@/components/shared/brand";
import { btnClass } from "@/components/shared/ui";

// Unified people finder. Replaces the old chat-only search box: one input that
// searches everyone, then splits results into known friends (status === 1) and
// new people. Friend rows get chat + snap actions; new-people rows get connect.
// `value`/`onChange` are owned by the parent so it can hide the default feed
// while a query is active.

const subtitleFor = (u) => [u.major, u.university].filter(Boolean).join(" · ");

const rowCls = "w-full min-h-[68px] px-4 py-3 flex items-center gap-3 bg-white rounded-3xl shadow-float";

function Who({ user, fallback }) {
  return (
    <>
      <ProfileAvatar profilePictureUrl={user.profile_picture_url} name={user.username[0].toUpperCase()} size={44} />
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[15px] font-semibold truncate">{user.username}</span>
        <span className="text-[13px] text-ink-60 truncate">{subtitleFor(user) || fallback}</span>
      </span>
    </>
  );
}

function FriendRow({ user, onChat, onSnap, busyChat }) {
  return (
    <li className={rowCls}>
      <Who user={user} fallback="Friend" />
      <button
        type="button"
        onClick={() => onChat(user)}
        disabled={busyChat}
        aria-label={`Chat with ${user.username}`}
        className="w-11 h-11 rounded-full bg-ink text-sand inline-flex items-center justify-center shrink-0 disabled:opacity-50 hover:bg-black"
      >
        {busyChat
          ? <span className="inline-block w-4 h-4 rounded-full border-2 border-sand/40 border-t-sand animate-spin" />
          : <Icon name="msg" size={18} stroke={2} />}
      </button>
      <button
        type="button"
        onClick={() => onSnap(user)}
        aria-label={`Send a snap to ${user.username}`}
        className="w-11 h-11 rounded-full bg-cobalt text-white inline-flex items-center justify-center shrink-0 hover:bg-cobalt-dark"
      >
        <Icon name="cam" size={18} stroke={2} />
      </button>
    </li>
  );
}

function StrangerRow({ user, onConnect }) {
  return (
    <li className={rowCls}>
      <Who user={user} fallback="Not friends yet" />
      {user.status === 0 ? (
        <span className="text-[13px] text-ink-60 pr-2 whitespace-nowrap">Request sent</span>
      ) : (
        <button type="button" onClick={() => onConnect(user.id)} aria-label={`Add ${user.username} as a friend`} className={btnClass("primary", "!px-4 shrink-0")}>
          <Icon name="plus" size={18} stroke={2.4} /> Add
        </button>
      )}
    </li>
  );
}

const NO_HITS = [];
export default function PeopleSearch({
  value,
  onChange,
  searchfriends,
  acceptedFriends = [],
  onChat,
  onSnap,
  onConnect,
  creatingDmFor,
  onShowQr,
  onScanQr,
}) {
  // `searchfriends` (GET /api/friends/search/) excludes existing friends by
  // design, so it only ever feeds the "new people" list. Known friends are
  // matched locally against the accepted-friends list the feed already holds.
  const [hits, setHits] = useState([]);
  const q = value.trim();

  // Mirrors SearchFriend.MIN_QUERY_LENGTH on the backend, which rejects shorter
  // queries because a one-character `icontains` matches enough of the directory
  // to enumerate it. Checking here too means we don't spend a rate-limited
  // request on a query the server is going to refuse anyway.
  const MIN_QUERY_LENGTH = 3;

  // Below the minimum there are no hits, so stale ones from a longer previous
  // query vanish as the user backspaces. At or above it the last hits stay up
  // until the next request lands.
  const results = q.length < MIN_QUERY_LENGTH ? NO_HITS : hits;

  useEffect(() => {
    if (q.length < MIN_QUERY_LENGTH) return;
    let cancelled = false;
    const t = setTimeout(() => {
      searchfriends(q).then((data) => {
        if (!cancelled) setHits(Array.isArray(data) ? data : []);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, searchfriends]);

  const friends = useMemo(() => {
    const needle = q.toLowerCase();
    if (!needle) return [];
    return acceptedFriends.filter((u) => {
      const haystack = [
        u.username,
        u.major,
        u.university,
        ...(u.shared_courses || []),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [acceptedFriends, q]);

  // The endpoint already omits friends; keep a guard in case that ever changes.
  // Gated on `q` so stale results from a cleared box don't linger.
  const strangers = useMemo(
    () => (q ? results.filter((u) => u.status !== 1) : []),
    [results, q]
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col md:flex-row md:items-center gap-2">
        <label className="relative flex items-center gap-2.5 bg-white shadow-float rounded-full pl-4 pr-1.5 min-h-[48px] flex-1 min-w-0 md:min-w-[200px]">
          <Icon name="search" size={18} color={T.ink60} stroke={2} />
          <span className="sr-only">Search people</span>
          <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Search friends and new people"
            className="flex-1 bg-transparent outline-none text-base text-ink placeholder:text-ink-40 min-w-0"
          />
          {value && (
            <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-60 hover:bg-ink-8">
              <Icon name="x" size={16} stroke={2} />
            </button>
          )}
        </label>
        {(onShowQr || onScanQr) && (
          <div className="flex items-center gap-2">
            {onShowQr && (
              <button type="button" onClick={onShowQr} className={btnClass("quiet", "flex-1 md:flex-initial whitespace-nowrap")}>
                <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 20 }}>qr_code</span>
                My QR code
              </button>
            )}
            {onScanQr && (
              <button type="button" onClick={onScanQr} className={btnClass("primary", "flex-1 md:flex-initial whitespace-nowrap")}>
                <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 20 }}>qr_code_scanner</span>
                Scan a code
              </button>
            )}
          </div>
        )}
      </div>

      {q && (
        <div className="flex flex-col gap-5">
          <section aria-labelledby="ps-friends" className="flex flex-col gap-2.5">
            <h2 id="ps-friends" className="t-display m-0 text-[22px]">Your friends <span className="font-sans text-[15px] font-normal text-ink-60">{friends.length}</span></h2>
            {friends.length === 0 ? (
              <p className="m-0 text-[15px] text-ink-60">No friends match “{q}”.</p>
            ) : (
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {friends.map((u) => (
                  <FriendRow key={u.id} user={u} onChat={onChat} onSnap={onSnap} busyChat={creatingDmFor === u.username} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="ps-new" className="flex flex-col gap-2.5">
            <h2 id="ps-new" className="t-display m-0 text-[22px]">New people <span className="font-sans text-[15px] font-normal text-ink-60">{strangers.length}</span></h2>
            {q.length < MIN_QUERY_LENGTH ? (
              <p className="m-0 text-[15px] text-ink-60">Type at least {MIN_QUERY_LENGTH} letters to search everyone.</p>
            ) : strangers.length === 0 ? (
              <p className="m-0 text-[15px] text-ink-60">No one new matches “{q}”.</p>
            ) : (
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {strangers.map((u) => <StrangerRow key={u.id} user={u} onConnect={onConnect} />)}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
