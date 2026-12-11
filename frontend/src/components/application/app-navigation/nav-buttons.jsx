import { T, FF, Icon } from "@/components/shared/brand";

// Count badge for nav surfaces (bell, feed tab). Cobalt with white mono digits.
export const CountBadge = ({ count, className = "" }) => {
  if (!count) return null;
  return (
    <span
      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-medium leading-none pointer-events-none ${className}`}
      style={{ background: T.cobalt, color: "#fff", fontFamily: FF.mono, boxShadow: `0 0 0 2px ${T.cream}` }}
    >
      {count > 9 ? "9+" : count}
    </span>
  );
};

// Round white "float" button holding the bell, with the unread count pinned to
// its top-right corner. Same on desktop header and mobile top bar.
export const BellButton = ({ count = 0, onClick, expanded }) => (
  <button
    type="button"
    onClick={onClick}
    data-tour="bell"
    aria-label={count > 0 ? `Notifications, ${count} new` : "Notifications"}
    aria-expanded={expanded}
    className="relative w-11 h-11 rounded-full bg-white shadow-float flex items-center justify-center flex-shrink-0 transition-colors hover:bg-paper"
  >
    <Icon name="bell" size={20} color={T.ink} stroke={2} />
    <CountBadge count={count} className="absolute -top-1 -right-1" />
  </button>
);
