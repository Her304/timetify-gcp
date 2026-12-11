import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Icon, Wordmark } from "@/components/shared/brand";
import { authenticatedFetch } from "@/utils/api";
import { NotificationsPanel } from "./NotificationsPanel";
import { NavIcon } from "./nav-icons";
import { NAV_ITEMS, activeNavKey, notificationCount } from "./nav-items";
import { BellButton, CountBadge } from "./nav-buttons";
import AddMenu from "./AddMenu";

// One tab in the white floating pill. Active = sand chip, bold ink; inactive =
// muted ink. Feed carries the unread-chat count when you're elsewhere.
const NavItem = ({ item, active, badge }) => (
  <a
    href={item.href}
    data-tour={item.tour}
    aria-current={active ? "page" : undefined}
    className={`relative inline-flex items-center gap-2 min-h-[48px] px-[18px] rounded-full text-[15px] whitespace-nowrap transition-colors ${
      active ? "bg-chip text-ink font-bold" : "text-ink-60 font-medium hover:text-ink"
    }`}
  >
    <NavIcon name={item.icon} size={20} active={active} />
    {item.label}
    {badge > 0 && <CountBadge count={badge} />}
  </a>
);

export const HeaderNavApp = ({ currentUser, onRespondToRequest, onRespondToEventInvite, onAddClass, onAddEvent, unreadChatCount = 0 }) => {
  const location = useLocation();
  const activeKey = activeNavKey(location.pathname);

  const [panelOpen, setPanelOpen] = useState(false);
  const [notifications, setNotifications] = useState(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const bellRef = useRef(null);

  const fetchNotifications = async () => {
    setNotifLoading(true);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/notifications/`);
      if (res.ok) setNotifications(await res.json());
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => { fetchNotifications(); }, []);

  // Close on outside click
  useEffect(() => {
    if (!panelOpen) return;
    const handler = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) setPanelOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [panelOpen]);

  const handleRespondToRequest = async (id, action) => {
    await onRespondToRequest?.(id, action);
    fetchNotifications();
  };

  const handleRespondToEventInvite = async (id, action, resolution) => {
    const result = await onRespondToEventInvite?.(id, action, resolution);
    fetchNotifications();
    return result;
  };

  const unreadCount = notificationCount(notifications);

  return (
    <header className="hidden md:flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-cream px-8 py-4 flex-shrink-0 sticky top-0 z-30">
      <a href="/" aria-label="Timetify home" className="inline-flex items-center flex-shrink-0">
        <Wordmark withMark size={24} />
      </a>

      <nav
        aria-label="Main"
        className="flex gap-1 p-[5px] rounded-full bg-white border border-[#EAE3D5] shadow-float"
      >
        {NAV_ITEMS.map((item) => (
          <NavItem
            key={item.key}
            item={item}
            active={activeKey === item.key}
            badge={item.key === "feed" && activeKey !== "feed" ? unreadChatCount : 0}
          />
        ))}
      </nav>

      <div className="flex items-center gap-2.5 flex-shrink-0">
        <div className="relative" ref={bellRef}>
          <BellButton
            count={unreadCount}
            expanded={panelOpen}
            onClick={() => {
              const next = !panelOpen;
              setPanelOpen(next);
              if (next) fetchNotifications();
            }}
          />
          {panelOpen && (
            <NotificationsPanel
              notifications={notifications}
              loading={notifLoading}
              currentUser={currentUser}
              onRespondToRequest={handleRespondToRequest}
              onRespondToEventInvite={handleRespondToEventInvite}
              onRefresh={fetchNotifications}
              onClose={() => setPanelOpen(false)}
            />
          )}
        </div>

        {/* Primary action. Opens the add menu (course or event). */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setAddMenuOpen((v) => !v)}
            data-tour="add"
            aria-haspopup="menu"
            aria-expanded={addMenuOpen}
            className="inline-flex items-center gap-2 min-h-[48px] px-5 rounded-full bg-cobalt text-white text-[15px] font-bold shadow-[0_10px_24px_rgba(30,72,184,0.30)] transition-colors hover:bg-cobalt-dark"
          >
            <Icon name="plus" size={20} color="currentColor" stroke={2} />
            Add
          </button>
          {addMenuOpen && (
            <AddMenu
              variant="popover"
              onClose={() => setAddMenuOpen(false)}
              onAddClass={onAddClass}
              onAddEvent={onAddEvent}
            />
          )}
        </div>
      </div>
    </header>
  );
};
