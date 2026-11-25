import { useEffect, useState } from "react";
import { Wordmark } from "@/components/shared/brand";
import { authenticatedFetch } from "@/utils/api";
import { NotificationsPanel } from "./NotificationsPanel";
import { notificationCount } from "./nav-items";
import { BellButton } from "./nav-buttons";

// Mobile bell: owns the notifications fetch and opens NotificationsPanel as a
// full-screen sheet. Used by MobileTopBar and by screens that draw their own
// mobile header (the Week screen).
export const MobileBell = ({ currentUser, onRespondToRequest, onRespondToEventInvite }) => {
  const [panelOpen, setPanelOpen] = useState(false);
  const [notifications, setNotifications] = useState(null);
  const [notifLoading, setNotifLoading] = useState(false);

  const fetchNotifications = async () => {
    setNotifLoading(true);
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/notifications/`);
      if (res.ok) setNotifications(await res.json());
    } finally {
      setNotifLoading(false);
    }
  };

  useEffect(() => {
    if (currentUser) fetchNotifications();
  }, [currentUser]);

  // Lock body scroll while the full-screen sheet is open so the page
  // underneath doesn't drift on touch devices.
  useEffect(() => {
    if (!panelOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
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

  if (!currentUser) return null;

  return (
    <>
      <BellButton
        count={notificationCount(notifications)}
        expanded={panelOpen}
        onClick={() => {
          setPanelOpen(true);
          fetchNotifications();
        }}
      />
      {panelOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/30"
          onClick={() => setPanelOpen(false)}
        >
          <div
            className="absolute inset-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <NotificationsPanel
              variant="fullscreen"
              notifications={notifications}
              loading={notifLoading}
              currentUser={currentUser}
              onRespondToRequest={handleRespondToRequest}
              onRespondToEventInvite={handleRespondToEventInvite}
              onRefresh={fetchNotifications}
              onClose={() => setPanelOpen(false)}
            />
          </div>
        </div>
      )}
    </>
  );
};

// Mobile-only sticky top bar: logo + bell. The nav lives in the floating
// bottom pill. The Week screen hides this bar and draws its own header.
export const MobileTopBar = (props) => (
  <div className="md:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-2.5 bg-cream flex-shrink-0">
    <a href="/" aria-label="Timetify home" className="inline-flex items-center">
      <Wordmark withMark size={20} />
    </a>
    <MobileBell {...props} />
  </div>
);

export default MobileTopBar;
