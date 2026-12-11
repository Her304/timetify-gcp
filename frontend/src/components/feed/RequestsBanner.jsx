import { ProfileAvatar, Icon } from "@/components/shared/brand";

// Accept / decline list for incoming friend requests. Renders nothing when
// there are none.
export default function RequestsBanner({ friendRequests = [], onRespond }) {
  if (!friendRequests || friendRequests.length === 0) return null;
  return (
    <section aria-labelledby="feed-requests" className="flex flex-col gap-2.5">
      <h2 id="feed-requests" className="t-display m-0 text-[22px]">
        Friend requests <span className="font-sans text-[15px] font-normal text-ink-60">{friendRequests.length}</span>
      </h2>
      <ul className="m-0 p-0 list-none bg-white rounded-3xl shadow-float overflow-hidden">
        {friendRequests.map((fship, i) => {
          const r = fship.friend_details;
          if (!r) return null;
          const sub = [r.major, r.university].filter(Boolean).join(" · ");
          return (
            <li key={fship.id} className={`px-4 py-3 flex items-center gap-3 ${i > 0 ? "border-t border-ink-15" : ""}`}>
              <ProfileAvatar profilePictureUrl={r.profile_picture_url} name={r.username[0].toUpperCase()} size={44} />
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="text-[15px] font-semibold truncate">{r.username}</span>
                <span className="text-[13px] text-ink-60 truncate">{sub || "Wants to be friends"}</span>
              </span>
              <button
                type="button"
                onClick={() => onRespond(fship.id, "accept")}
                aria-label={`Accept ${r.username}`}
                className="w-11 h-11 rounded-full bg-cobalt text-white inline-flex items-center justify-center shrink-0 hover:bg-cobalt-dark"
              >
                <Icon name="check" size={18} stroke={2.4} />
              </button>
              <button
                type="button"
                onClick={() => onRespond(fship.id, "reject")}
                aria-label={`Decline ${r.username}`}
                className="w-11 h-11 rounded-full bg-white border border-ink-15 text-ink-60 inline-flex items-center justify-center shrink-0 hover:bg-paper"
              >
                <Icon name="x" size={18} stroke={2} />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
