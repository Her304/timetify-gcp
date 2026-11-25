import { useState } from "react";
import { useLocation } from "react-router-dom";
import { T, Icon } from "@/components/shared/brand";
import { NavIcon } from "./nav-icons";
import { NAV_ITEMS, activeNavKey } from "./nav-items";
import AddMenu from "./AddMenu";

// One tab: icon over an 11px label. Active = sand chip with bold ink;
// inactive = muted ink. Tabs share the pill's width so four fit beside the
// "+" button down to a 320px screen.
const TabBtn = ({ item, active, badgeDot }) => (
  <a
    href={item.href}
    data-tour={item.tour}
    aria-current={active ? "page" : undefined}
    className={`relative flex-1 min-w-0 max-w-[76px] h-[54px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors ${
      active ? "bg-chip text-ink font-bold" : "text-ink-60 font-medium"
    }`}
  >
    <NavIcon name={item.icon} size={22} active={active} />
    <span className="truncate max-w-full">{item.label}</span>
    {badgeDot && (
      <>
        <span
          aria-hidden="true"
          className="absolute top-2 right-[calc(50%-17px)] w-2.5 h-2.5 rounded-full"
          style={{ background: T.cobalt, boxShadow: "0 0 0 2px #fff" }}
        />
        <span className="sr-only">, unread messages</span>
      </>
    )}
  </a>
);

export const MobileBottomNav = ({ unreadChatCount = 0, onAddClass, onAddEvent }) => {
  const location = useLocation();
  const activeKey = activeNavKey(location.pathname);
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  return (
    <>
      {/* Fade the page out under the floating nav so content never reads
          through it. Scrollable pages that show this nav add pb-24. */}
      <div
        aria-hidden="true"
        className="md:hidden fixed left-0 right-0 bottom-0 h-[130px] z-30 pointer-events-none"
        style={{ background: `linear-gradient(180deg, rgba(255,251,243,0) 0%, ${T.cream} 70%)` }}
      />
      <div className="md:hidden fixed bottom-5 left-0 right-0 z-40 flex items-center justify-between gap-3 px-4 pointer-events-none">
        <nav
          aria-label="Main"
          className="flex-1 max-w-[324px] flex gap-1 p-1.5 rounded-full pointer-events-auto shadow-float border border-[#EAE3D5]"
          style={{ background: "rgba(255,255,255,0.94)" }}
        >
          {NAV_ITEMS.map((item) => (
            <TabBtn
              key={item.key}
              item={item}
              active={activeKey === item.key}
              badgeDot={item.key === "feed" && activeKey !== "feed" && unreadChatCount > 0}
            />
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setAddMenuOpen(true)}
          aria-label="Add a course or event"
          aria-haspopup="dialog"
          data-tour="add"
          className="w-[62px] h-[62px] rounded-full bg-cobalt text-white flex items-center justify-center shrink-0 pointer-events-auto shadow-fab transition-transform active:scale-95"
        >
          <Icon name="plus" size={28} color="currentColor" stroke={2} />
        </button>
      </div>
      {addMenuOpen && (
        <AddMenu
          variant="sheet"
          onClose={() => setAddMenuOpen(false)}
          onAddClass={onAddClass}
          onAddEvent={onAddEvent}
        />
      )}
    </>
  );
};
