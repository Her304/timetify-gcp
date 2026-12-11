import { T, ProfileAvatar } from "@/components/shared/brand";
import { timeAgo, colorForUser, isLiveSnap } from "./utils";

const resolveMediaUrl = (url) => {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  return `${import.meta.env.VITE_API_URL}${url}`;
};

// One friend's snap-preview card: the latest snap thumbnail with the friend's
// avatar tucked into the bottom-right corner, username underneath. Cobalt
// ring while the snap is live (< 30 min).
function SnapPreviewCard({ tile, onClick }) {
  const snap = tile.snaps[0];
  const mediaUrl = resolveMediaUrl(snap?.media_url);
  const live = tile.snaps.some((s) => isLiveSnap(s.created_at));
  const bg = colorForUser(tile.username);
  return (
    <button
      type="button"
      onClick={() => onClick(tile)}
      aria-label={`${tile.username}'s snap${live ? ", posted just now" : ""}`}
      className="flex flex-col items-center gap-1.5 flex-shrink-0 hover:opacity-90 transition-opacity"
    >
      <div
        className="relative rounded-2xl overflow-hidden"
        style={{
          width: 92,
          height: 116,
          background: T.ink,
          boxShadow: live ? `0 0 0 3px ${T.cobalt}` : `0 0 0 1px ${T.ink15}`,
        }}
      >
        {mediaUrl ? (
          snap.media_type === "video" ? (
            <video
              src={mediaUrl}
              className="w-full h-full object-cover"
              muted
              playsInline
              preload="metadata"
            />
          ) : (
            <img src={mediaUrl} alt="" className="w-full h-full object-cover" />
          )
        ) : (
          <div className="w-full h-full" style={{ background: bg, opacity: 0.4 }} />
        )}
        <div className="absolute bottom-1 right-1">
          <ProfileAvatar
            profilePictureUrl={tile.friend?.profile_picture_url}
            name={tile.username[0].toUpperCase()}
            bg={bg}
            fg={T.ink}
            size={28}
            ring="#fff"
          />
        </div>
      </div>
      <span className="text-[13px] text-ink-60 leading-none truncate max-w-[92px]">
        {tile.username}
      </span>
    </button>
  );
}

export default function AvatarRow({
  orderedTiles,
  currentUser,
  myStatus,
  addDisabled,
  onAddClick,
  onTileClick,
}) {
  const snapTiles = orderedTiles.filter((t) => t.hasSnap);
  return (
    <div className="flex md:flex-wrap gap-4 overflow-x-auto md:overflow-visible -mx-1 px-2 pb-1 md:pb-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* me / add-a-snap tile — mirrors the snap-card footprint so the row lines up */}
      <button
        type="button"
        onClick={onAddClick}
        disabled={addDisabled}
        aria-label="Post a snap"
        className="flex flex-col items-center gap-1.5 flex-shrink-0 hover:opacity-80 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <div
          className="relative rounded-2xl flex items-center justify-center"
          style={{ width: 92, height: 116, background: "#fff", boxShadow: `0 0 0 1px ${T.ink15}` }}
        >
          <div className="relative">
            <ProfileAvatar
              profilePictureUrl={currentUser?.profile_picture_url}
              name={(currentUser?.username || "?")[0].toUpperCase()}
              bg={T.cobalt}
              fg={T.sand}
              size={48}
            />
            <span
              className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full flex items-center justify-center text-base font-bold leading-none"
              style={{ background: T.ink, color: "#fff", border: `2px solid #fff` }}
            >
              +
            </span>
          </div>
        </div>
        {myStatus ? (
          <span className="text-[13px] leading-none truncate max-w-[92px] text-cobalt">
            {myStatus.snappedAt ? `Snapped ${timeAgo(myStatus.snappedAt)}` : `Snap ${myStatus.courseCode}`}
          </span>
        ) : (
          <span className="text-[13px] text-ink-60 leading-none">You</span>
        )}
      </button>

      {snapTiles.map((t) => (
        <SnapPreviewCard key={t.username} tile={t} onClick={onTileClick} />
      ))}
    </div>
  );
}
