// Primary-nav icons (desktop header pill + mobile bottom pill), drawn as
// 24px stroke icons to match the Overprint design. Active tabs thicken the
// stroke (2.3 vs 2). Keep this list small — nav-only icons live here;
// everything else stays in brand.jsx `Icon`.

const NAV_ICONS = {
  week: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="3" />
      <path d="M8 2v4M16 2v4M3 10h18" />
    </>
  ),
  classes: (
    <>
      <path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5z" />
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M9 7h7" />
    </>
  ),
  feed: (
    <>
      <path d="M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5z" />
      <path d="M9 11.5h.01M12.5 11.5h.01M16 11.5h.01" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
};
// Back-compat names used outside the nav (add.jsx uses "schedule").
NAV_ICONS.schedule = NAV_ICONS.week;
NAV_ICONS.friends = NAV_ICONS.feed;

export const NavIcon = ({ name, size = 20, active = false }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={active ? 2.3 : 2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    style={{ flexShrink: 0, display: "block" }}
  >
    {NAV_ICONS[name]}
  </svg>
);
