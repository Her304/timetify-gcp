# Timetify — Design System ("Overprint")

The brand and UI rules the app is built on. Source of truth for values is
code: `frontend/src/components/shared/tokens.js` (JS), mirrored in
`frontend/tailwind.config.js` (utility classes) and `frontend/src/index.css`
(CSS variables). Change all three together.

Light mode only for now. Every colour lives in a token, so a dark theme is a
variable swap, not a redesign.

---

## 1. Idea

Timetify shows where your week and your friends' weeks overlap. The visual
language follows that: **shape says what a thing is, colour says whose it is**.
Cobalt is you, coral is your friends, marigold (with the lens) is what you
share. Courses are soft colours with ink text; events are solid with white
text, so the two never read as each other.

Voice: plain, friendly, **sentence case** everywhere (headings, buttons,
labels, errors). No "u/ur" texting shorthand. Times are 24-hour in DM Mono
(`09:00`, `14:30–16:00`). Legal pages keep their wording as written.

---

## 2. Colour

### Roles

| Token | Hex | Use |
|---|---|---|
| `cobalt` | `#1E48B8` | You: primary buttons, focus, your avatar, your bubbles, links, the brand |
| `cobaltDk` | `#17388F` | Hover/pressed cobalt |
| `cobaltLt` | `#E3E9FA` | Selected rows, reply chips, info notices |
| `friend` | `#FF7A5C` | Friends: their avatars (ink initial), their classes, free slots |
| `marigold` | `#FFB627` | **Shared**: shared classes, free-together time, invites, RSVPs. Always with the lens |
| `marigoldLt` / `marigoldDk` | `#FFEBC2` / `#6B4A10` | Marigold fills / text on them |
| `exam` / `examLt` / `examDk` | `#B4232F` / `#F7D9DC` / `#8E1B26` | Exams, destructive actions, errors |
| `due` / `dueLt` | `#0F6A66` / `#D3ECE9` | Deadlines, "Going", success |

### Neutrals

| Token | Hex | Use |
|---|---|---|
| `ink` | `#17161A` | Text, dark buttons |
| `ink60` | `#5D5850` | Secondary text (solid, so small text keeps 4.5:1 on cream) |
| `ink40` | 40% ink | Placeholders only |
| `ink15` | `#DDD5C5` | Lines, borders |
| `ink08` | 6% ink | Hover washes, skeletons |
| `cream` | `#FFFBF3` | App ground (signed in and out) |
| `paper` | `#FBF9F4` | Quiet panels inside white cards |
| `sand` | `#F4EFE4` | Text on cobalt; avatar disc ground |
| `chip` | `#E9E3D7` | Neutral tags, segmented-control track |

### Course colours

Light fills, **ink text**, assigned by `utils/course-colors.js`
`courseColorMap()` in the order the user added courses (ascending id, one per
base code, so a lab shares its course's colour and adding a course never
recolours old ones): cornflower `#9AA8FF`, coral `#FF9F86`, marigold
`#FFCB57`, mint `#86D9BD`, lilac `#C6B4FF`, sky `#93CEF2`, pistachio
`#C8E085`, pink `#FFA6CC`. Each has a Bauhaus tile composition
(`class/class-ui.jsx` `CourseTile`).

### Event colours

Solid fills, **white text**, chosen per event (`Event.color`, default cobalt):
cobalt (study sessions), plum `#7B3AA6` (clubs), berry `#B03A8C` (social),
moss `#4A7A1C` (sport), brass `#8A5A10` (work), graphite `#45434C`
(personal). Exam red, due teal and marigold are **reserved** and never offered;
the API rejects them. Picker: `events/EventColorPicker.jsx`.

### Rules

- Invites are **dashed marigold with the lens** until accepted, then take the
  event's solid colour.
- Shared classes keep their course colour and carry the lens (marigold
  everywhere would hide course colours). Friend-only classes are white with a
  coral outline.
- Redacted friend events (private, not invited) are striped and not clickable.
- Don't put cobalt text on dark ink; on dark surfaces use white/sand, with
  marigold for emphasis.

---

## 3. Type

| Family | Token | Use |
|---|---|---|
| **Fraunces** (variable, SemiBold 600, `SOFT` 100, −0.02em) | `FF.display`, `DISPLAY`, `.t-display` | Headings, big numbers, names on pop-ups |
| **Jost** | `FF.sans` (default body) | Everything else |
| **DM Mono** | `FF.mono`, `font-mono` | Times, codes, eyebrows (uppercase, 0.06em) |

Self-hosted latin woff2 in `public/fonts/`, `@font-face` inlined into
`index.html` (see [SEO](CLAUDE/seo.md)). Body text is 15–17px; captions 13px;
nothing interactive below 13px.

The wordmark is lowercase **timetify** in Jost SemiBold — the one lowercase
word left in the brand.

---

## 4. Shapes and markers

`Marker` (`shared/brand.jsx`) is the shape vocabulary used where space is
tight (week strip, month grid, legends):

| Kind | Shape | Colour |
|---|---|---|
| class | circle with a hairline | course colour |
| event | rounded square | event colour |
| exam | triangle | exam red |
| deadline | diamond | due teal |
| invite | ring | marigold |

`Lens` is the half-moon that marks anything shared; always on or next to
marigold.

---

## 5. Components

Shared pieces live in `frontend/src/components/shared/`:

- **`Sheet.jsx`** — the one pop-up shell: bottom sheet on phones, centred card
  from `sm` up, cream panel, `rounded-[28px]`, `shadow-float`. Escape closes
  the top sheet only (sheets stack), focus moves in and back, body scroll
  locks. Props: `title` or `label`, `eyebrow`, `size` (sm 420 / md 560 / lg
  760), `header` (custom), `footer`, `zIndex`. Also exports `CloseButton`
  (44px white disc) and `FieldLabel`.
- **`ui.js`** — `btnClass(tone)` (44px pills: `primary` cobalt, `ink`,
  `outline`, `quiet` white+shadow, `danger`, `danger-outline`) and
  `fieldClass()` (white, line border, cobalt focus ring, 44px).
- **`brand.jsx`** — `Avatar`/`ProfileAvatar` (friends coral with ink initial;
  you cobalt with sand), `Marker`, `Lens`, `Toggle` (cobalt on), `Icon`
  (stroke set; add a path here before using a new name), `AppMark`,
  `LogoMark`, `Wordmark`, `MonoLabel`, `PillBtn`, `Chip`.
- **`week/week-ui.jsx`** — `Tag` (tones: due, going, exam, guess, neutral),
  `RoundButton`, `ViewSwitch`, `MonthPicker`, `TodayButton`, `SectionHead`,
  `Legend`.
- **`class/class-ui.jsx`** — `CourseTile`, `DateStub`, `ItemRow`.

Cards are white, `rounded-3xl`, `shadow-float` (`0 6px 20px ink/10%`) on
cream. Quiet sub-panels inside them use `paper`. Lists inside cards separate
rows with `ink15` lines.

Destructive actions confirm in place (second tap, or "Yes, drop it") rather
than opening another pop-up. Errors are `exam-light` panels with `exam-dark`
text and `role="alert"`.

---

## 6. Navigation

- **Desktop header** (`header-nav-app.jsx`, `md:` up): logo + wordmark,
  centred white pill nav (Schedule / Classes / Feed / Profile from
  `nav-items.js`, active = chip fill), bell (dropdown `NotificationsPanel`),
  cobalt **Add** button → `AddMenu` (Add course / Add event).
- **Phone** (`mobile-bottom-nav.jsx`): floating white pill with the four tabs
  (icon over label, active = chip) plus a separate cobalt "+" disc; a cream
  fade sits under it. Pages that show it pad `pb-24`/`pb-28`. Hidden on chat
  threads. `MobileTopBar` (logo + bell) on pages that don't draw their own
  header; Week, Classes and Add draw their own.
- **Signed out**: `HeaderNavigationBase` (logo, Sign in / Sign up) and the
  dark `Footer`.
- `data-tour` anchors (schedule, classes, bell, feed, profile, add) drive the
  onboarding tour.

---

## 7. Screens

- **Schedule** (`week/`): Day / Week / Month in the URL (`?view=&date=`).
  Phones open on Day with a course-tinted header, week strip and "Next class"
  hero; desktop opens on Week with a side column (next class, first pending
  invite with inline Yes/No, exam/due/skipped/plan cards). The Today button
  always shows on desktop; on phones only once you've moved away. A
  **Showing** row (`week/FriendFilter.jsx`) sits under the header: a chip-track
  segmented control (Just me / All friends / Choose friends, the last opening a
  ticked list in a `Sheet`) and coral avatar chips that show or hide one friend
  with a tap (on = white with a coral outline, off = faded). It applies to all
  three views, so friend-only classes (white, coral outline) appear in Day and
  Month too when friends are shown.
  In the Week grid, overlapping blocks (`week/grid-lanes.js`) sit side by side
  on desktop, each widening into lanes free for its own time. Phone day
  columns are too narrow to split, so there they overlap: each later block is
  shifted right and drawn on top with a thin cream edge, and at the same start
  my block goes on top of a friend's. A block whose title is covered shows its
  first word only; titles never break mid-word.
- **Classes** (`class/`): course cards with tiles, a "Coming up" list, the
  class page (tile, stats, Study session / Export / Edit, Coming up, Topics)
  and the white-card course editor.
- **Add course** (`add/`): upload card that starts on pick, review checklist
  (unticked = not saved), clash screen, success with calendar export.
- **Feed** (`feed/`): search pill + QR, filter pills, snap cards, friend
  requests, group chats, messages.
- **Chat** (`chat/ChatThread.jsx`): white card on cream; my bubbles cobalt,
  theirs white with a line; marigold "Find a time"; side cards for shared
  classes (marigold + lens) and snaps.
- **Profile** (`user/profile.jsx`): identity card (sand disc, cobalt Fraunces
  initial, Classes / Friends / Events this week), Account card, settings
  disclosures, friends, courses, blocked, log out.
- **Landing**: cobalt signature panel ("Where your weeks overlap."), then the
  scroll story, features and a cobalt call to action.
- **Snap camera/viewer**: deliberately dark; white shutter, exam red while
  recording, white selected pills.

---

## 8. Motion

Functional UI barely moves: colour/opacity transitions, the toggle knob, the
sheet appearing. The landing page's scroll story (framer-motion) is the one
place motion is editorial. Respect `prefers-reduced-motion` when adding more.

---

## 9. Accessibility

- 44px minimum touch targets for anything tappable.
- Icon-only buttons carry `aria-label`; toggles `role="switch"`; segmented
  controls and pickers use `aria-pressed` / `role="radio"`.
- Sheets are `role="dialog"` + `aria-modal`, labelled by their heading.
- Shape plus colour, never colour alone (markers, tags with words).
- `ink60` is solid so secondary text passes 4.5:1 on cream and white.

---

## 10. Other surfaces

- **Emails** (`backend/templates/emails/`): cream ground, white card, cobalt
  pill button, Fraunces/Jost/DM Mono via Google Fonts (email only).
- **OAuth and API pages** (`backend/templates/base.html`,
  `rest_framework/base.html` + `timetify_api.css`): same palette, fonts from
  same-origin `/fonts/fonts.css`, no third-party assets.
- **OG card**: `frontend/scripts/generate-og-cover.py` → `public/og-cover.png`.
- **LMS extension** (`extension/`): icons from `public/brand/icon.svg`, panel
  in the same palette (system fonts — it runs inside D2L).
