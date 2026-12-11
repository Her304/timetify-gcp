# Navigation

Tabs = **Schedule (`/`, the Week screen) / Classes (`/class`) / Feed (`/feed`) / Profile (`/profile`)**, defined once in `app-navigation/nav-items.js` (`NAV_ITEMS`, `activeNavKey`) and shared by both navs. `/Add` and `/class/:name` light Classes; `/chat/:id` lights Feed. **No `/friend` route** — friends live in `/feed`.

- **Desktop:** sticky `header-nav-app.jsx` — logo lockup left, tabs in a white floating pill (active = `bg-chip` bold), bell + cobalt "Add" button right. No avatar or log out in the header; **log out lives on `/profile`** at every width.
- **Mobile:** `mobile-top-bar.jsx` (logo + bell) + `mobile-bottom-nav.jsx` (white pill with the 4 tabs, separate 62px cobalt "+" disc, cream fade behind). Both hidden on `/chat/<id>`; scrollable pages add `pb-24`.
- **Add menu** (`AddMenu.jsx`): "Add course" → `/Add`, "Add event" → `/add-event`. Popover on desktop, bottom sheet on mobile.
- Bell badge math is `notificationCount()` in `nav-items.js`; `BellButton`/`CountBadge` in `nav-buttons.jsx`.
- Onboarding tour anchors (`data-tour`): `schedule` (Schedule tab), `classes`, `bell`, `feed`, `profile`, `add`. Steps are `ONBOARDING_STEPS` in `App.jsx`.
- `AppShell` polls `/api/chats/unread/` every 30 s; the count shows on the Feed tab when you're not on it.
