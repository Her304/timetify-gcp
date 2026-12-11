// Primary nav tabs, shared by the desktop header and the mobile bottom pill so
// both agree on order, labels and which tab is active. `tour` is the
// data-tour anchor OnboardingTour spotlights (see ONBOARDING_STEPS in App.jsx).

export const NAV_ITEMS = [
  { key: "week", href: "/", label: "Schedule", icon: "week", tour: "schedule" },
  { key: "classes", href: "/class", label: "Classes", icon: "classes", tour: "classes" },
  { key: "feed", href: "/feed", label: "Feed", icon: "feed", tour: "feed" },
  { key: "profile", href: "/profile", label: "Profile", icon: "profile", tour: "profile" },
];

export function activeNavKey(path) {
  if (path === "/") return "week";
  if (path === "/class" || path.startsWith("/class/") || path === "/Add") return "classes";
  if (path === "/feed" || path.startsWith("/chat/")) return "feed";
  if (path === "/profile") return "profile";
  return null;
}

// Bell badge: actionable items the user can still act on — friend requests,
// unseen snaps, pending event/study invites and join requests, reports
// against them that are still appealable, plus invite responses from the
// last 7 days. Filed-report status updates are passive and don't count.
export function notificationCount(notifications) {
  if (!notifications) return 0;
  const actionableReports = (notifications.reports_received || []).filter((r) => r.can_appeal).length;
  const recentInviteResponses = (notifications.event_invite_responses || []).filter((r) => {
    if (!r.responded_at) return false;
    const diffDays = (Date.now() - new Date(r.responded_at).getTime()) / (1000 * 60 * 60 * 24);
    return diffDays <= 7;
  }).length;
  return (
    (notifications.friend_requests?.length ?? 0) +
    (notifications.new_snaps?.length ?? 0) +
    (notifications.event_invites?.length ?? 0) +
    (notifications.event_join_requests?.length ?? 0) +
    (notifications.study_invites?.length ?? 0) +
    actionableReports +
    recentInviteResponses
  );
}
