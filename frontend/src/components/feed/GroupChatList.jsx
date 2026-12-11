import { ProfileAvatar, Icon } from "@/components/shared/brand";
import { timeAgo } from "./utils";

const GROUP_CAP = 5;

export default function GroupChatList({
  groupChats,
  filteredGroups,
  search,
  expanded,
  onToggleExpanded,
  onOpenChat,
  onOpenCreate,
}) {
  const q = search.trim();
  const visibleGroups = q || expanded ? filteredGroups : filteredGroups.slice(0, GROUP_CAP);

  return (
    <section aria-labelledby="feed-groups" className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="feed-groups" className="t-display m-0 text-[22px]">Group chats</h2>
        <button type="button" onClick={onOpenCreate} className="min-h-[40px] px-3.5 rounded-full text-[15px] font-semibold text-cobalt hover:bg-cobalt-light inline-flex items-center gap-1.5">
          <Icon name="plus" size={18} stroke={2.4} /> New group
        </button>
      </div>
      {groupChats.length === 0 ? (
        <button
          type="button"
          onClick={onOpenCreate}
          className="min-h-[64px] rounded-3xl border-[1.5px] border-dashed border-ink-15 px-5 text-left text-[15px] text-ink-60 hover:bg-paper"
        >
          Start a group chat with friends
        </button>
      ) : visibleGroups.length === 0 ? (
        <p className="m-0 bg-white rounded-3xl shadow-float p-6 text-center text-[15px] text-ink-60">No groups match “{search}”.</p>
      ) : (
        <ul className="m-0 p-0 list-none bg-white rounded-3xl shadow-float overflow-hidden">
          {visibleGroups.map((g, i) => {
            const lm = g.last_message;
            const unread = g.unread_count || 0;
            const sender = lm?.sender_username ? `${lm.sender_username}: ` : "";
            const preview3 = (g.members_preview || []).slice(0, 3);
            return (
              <li key={g.id} className={i > 0 ? "border-t border-ink-15" : ""}>
                <button
                  type="button"
                  onClick={() => onOpenChat(g.id)}
                  className="w-full min-h-[68px] px-4 py-3 flex items-center gap-3 text-left hover:bg-paper transition-colors"
                >
                  <span className="relative w-12 h-12 shrink-0" aria-hidden="true">
                    {preview3.map((u, j) => (
                      <span key={u.id} className="absolute" style={{ left: j === 0 ? 0 : j === 1 ? 16 : 8, top: j === 2 ? 18 : 0, zIndex: 3 - j }}>
                        <ProfileAvatar profilePictureUrl={u.profile_picture_url} name={u.username[0].toUpperCase()} size={28} ring="#fff" />
                      </span>
                    ))}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="flex items-center gap-2">
                      <span className="text-[15px] font-semibold truncate">{g.name}</span>
                      <span className="text-[13px] text-ink-60 shrink-0">{g.member_count}</span>
                      {unread > 0 && <span className="w-2.5 h-2.5 rounded-full bg-cobalt shrink-0" aria-label="Unread messages" />}
                    </span>
                    <span className={`text-[13px] truncate ${unread > 0 ? "font-semibold text-ink" : "text-ink-60"}`}>
                      {lm ? (lm.is_removed ? <>{sender}<span className="italic">Message removed</span></> : `${sender}${lm.content}`) : "Say hello"}
                    </span>
                  </span>
                  {lm && <span className="text-[13px] text-ink-60 whitespace-nowrap shrink-0">{timeAgo(lm.created_at)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!q && filteredGroups.length > GROUP_CAP && (
        <button type="button" onClick={onToggleExpanded} className="self-start min-h-[44px] text-[15px] font-semibold text-cobalt hover:text-ink">
          {expanded ? "Show fewer" : `Show ${filteredGroups.length - GROUP_CAP} more`}
        </button>
      )}
    </section>
  );
}

