import { Lens, ProfileAvatar } from "@/components/shared/brand";
import { timeAgo } from "./utils";

const DM_CAP = 10;

// First two shared course codes, "…" past two. Empty string when none.
const sharedClassLabel = (friend) => {
  const codes = friend?.shared_courses || [];
  if (codes.length === 0) return "";
  const head = codes.slice(0, 2).join(", ");
  return codes.length > 2 ? `${head} …` : head;
};

export default function DmInboxList({
  inboxRows,
  filteredRows,
  search,
  expanded,
  onToggleExpanded,
  onOpenChat,
  creatingDmFor,
}) {
  const q = search.trim();
  const visibleRows = q || expanded ? filteredRows : filteredRows.slice(0, DM_CAP);

  return (
    <section aria-labelledby="feed-messages" className="flex flex-col gap-2.5">
      <h2 id="feed-messages" className="t-display m-0 text-[22px]">Messages</h2>
      {inboxRows.length === 0 ? (
        <p className="m-0 bg-white rounded-3xl shadow-float p-8 text-center text-[15px] text-ink-60">No friends yet. Search above to find people.</p>
      ) : visibleRows.length === 0 ? (
        <p className="m-0 bg-white rounded-3xl shadow-float p-6 text-center text-[15px] text-ink-60">No chats match “{search}”.</p>
      ) : (
        <ul className="m-0 p-0 list-none bg-white rounded-3xl shadow-float overflow-hidden">
          {visibleRows.map((t, i) => {
            const lm = t.chat?.last_message;
            const unread = t.chat?.unread_count || 0;
            const busy = creatingDmFor === t.username;
            const classes = sharedClassLabel(t.friend);
            let preview;
            if (lm) preview = lm.is_removed ? <span className="italic">Message removed</span> : lm.content;
            else if (t.hasSnap) preview = `Snapped ${timeAgo(t.friend.last_snap_at)}`;
            else preview = "Say hello";
            const timeChip = lm ? timeAgo(lm.created_at) : t.hasSnap ? "Snap" : null;
            return (
              <li key={t.username} className={i > 0 ? "border-t border-ink-15" : ""}>
                <button
                  type="button"
                  onClick={() => onOpenChat(t.friend)}
                  disabled={busy}
                  className="relative w-full min-h-[68px] px-4 py-3 flex items-center gap-3 text-left hover:bg-paper transition-colors disabled:opacity-60"
                >
                  <ProfileAvatar profilePictureUrl={t.friend?.profile_picture_url} name={t.username[0].toUpperCase()} size={44} />
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold truncate">{t.username}</span>
                      {unread > 0 && <span className="w-2.5 h-2.5 rounded-full bg-cobalt shrink-0" aria-label="Unread messages" />}
                    </span>
                    {classes && !unread ? (
                      <span className="text-[13px] text-ink-60 truncate inline-flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded-full bg-marigold inline-flex items-center justify-center shrink-0" aria-hidden="true"><Lens size={9} /></span>
                        <span className="sr-only">Shared classes: </span>
                        <span className="font-mono truncate">{classes}</span>
                      </span>
                    ) : (
                      <span className={`text-[13px] truncate ${unread > 0 ? "font-semibold text-ink" : "text-ink-60"}`}>{preview}</span>
                    )}
                  </span>
                  {busy ? (
                    <span className="inline-block w-5 h-5 rounded-full border-2 border-ink-15 border-t-cobalt animate-spin shrink-0" aria-label="Opening" />
                  ) : timeChip ? (
                    <span className="text-[13px] text-ink-60 whitespace-nowrap shrink-0">{timeChip}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!q && filteredRows.length > DM_CAP && (
        <button type="button" onClick={onToggleExpanded} className="self-start min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
          {expanded ? "Show fewer" : `Show ${filteredRows.length - DM_CAP} more`}
        </button>
      )}
    </section>
  );
}
