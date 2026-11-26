import { ProfileAvatar } from "@/components/shared/brand";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";

// A friend's details plus remove / block, from the "Details" button on a
// friend row on Profile.
export default function FriendDetailsModal({ friend, busy, onClose, onUnfriend, onBlock }) {
  if (!friend) return null;
  const school = [friend.university, friend.major].filter(Boolean).join(" · ");
  return (
    <Sheet eyebrow="Friend" label={friend.username} onClose={onClose} size="sm">
      <div className="flex flex-col items-center gap-3 text-center pt-1">
        <ProfileAvatar profilePictureUrl={friend.profile_picture_url} name={(friend.username || "?")[0].toUpperCase()} size={80} />
        <div className="flex flex-col gap-1">
          <h2 className="t-display m-0 text-[28px] leading-none">{friend.username}</h2>
          {school && <p className="m-0 text-[15px] text-ink-60">{school}</p>}
          {friend.grad_year && <p className="m-0 text-[15px] text-ink-60">Class of {friend.grad_year}</p>}
        </div>
      </div>
      <div className="flex flex-col gap-2 mt-6">
        <button type="button" onClick={() => onUnfriend(friend)} disabled={busy} className={btnClass("outline", "w-full")}>
          {busy ? "…" : "Remove friend"}
        </button>
        <button type="button" onClick={() => onBlock(friend)} disabled={busy} className={btnClass("danger-outline", "w-full")}>
          {busy ? "…" : "Block"}
        </button>
      </div>
    </Sheet>
  );
}
