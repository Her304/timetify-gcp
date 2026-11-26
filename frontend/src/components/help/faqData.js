/**
 * Help-page FAQ content.
 *
 * Extracted from help.jsx so it can be imported by plain-Node tooling:
 * scripts/prerender.mjs builds the FAQPage structured data from this exact
 * array, and Node cannot import a .jsx module. Keeping one copy means the
 * schema can never drift from what the page actually renders.
 */

export const FAQ_SECTIONS = [
  {
    id: "start",
    label: "Getting started",
    items: [
      {
        q: "How do I create an account?",
        a: "Select “Sign up” and complete the basic details — name, email address, username, and password. You will need to accept the terms in order to continue (marketing emails are optional). You may also add a profile photograph if you wish. Once complete, you will be logged in automatically and taken directly to your schedule.",
      },
      {
        q: "What happens the first time I log in?",
        a: "New accounts receive a brief guided tour highlighting the schedule, feed, notifications, profile, and the “+” button. This tour appears only once, and completing it takes you directly to adding your first class.",
      },
    ],
  },
  {
    id: "schedule",
    label: "Your schedule",
    items: [
      {
        q: "How do I add my classes?",
        a: "Select the “+” button and choose “Add course”. You may either upload your syllabus document — Timetify's AI will read it for you, extracting the course name, meeting days and times, term weeks, examinations, and assignments — or select “Add a class by hand” to enter a class by hand. Once the artificial intelligence has finished, you will reach a review step where every class and its recurring assignments can be checked and adjusted before anything is added to your schedule.",
        shot: { src: "/help/syllabus-upload.mp4", name: "syllabus-upload.mp4", video: true },
      },
      {
        q: "What if the artificial intelligence makes a mistake?",
        a: "Before anything is saved, you will see a review screen on which every field can be edited. If a date is missing because the syllabus referred only to, for example, “week three”, enter your term start and end dates and select “Refine with my dates”; the artificial intelligence will then resolve the missing dates. You are permitted three re-analyses per day. Where the syllabus gives no date at all — a final examination not yet scheduled by the registrar, for instance — you will be asked whether you know it; if you do not, Timetify may offer an estimated date, which you may accept or decline. Either way, the item is saved (as “not announced yet” or as an estimate), and neither kind is included in the calendar export. As the end of term approaches, Timetify will remind you to add any examination dates that are still outstanding.",
      },
      {
        q: "Can I edit or drop a class later?",
        a: "Open the class from your schedule and select the edit button to change its times, or to add or remove weeks, examinations, and assignments. Should you need to remove the class entirely, “Drop class” at the foot of the editor deletes it, together with everything associated with it, permanently.",
      },
    ],
  },
  {
    id: "friends",
    label: "Friends and availability",
    items: [
      {
        q: "How do I add friends?",
        a: "You may search for people from the feed page. Mutual friends are matched first, followed by other Timetify users.",
      },
      {
        q: "How can I see who is currently free?",
        a: "Your friends' current status — free, in class, or busy — is shown on the feed. Timetify never reveals the titles of your events to friends; it shows only whether you are free or not.",
      },
      {
        q: "How do I find a time that works for a group?",
        a: "Use “Find a time” to compare free periods across your friends and send a study invitation for a time that suits everyone.",
      },
    ],
  },
  {
    id: "events",
    label: "Events",
    items: [
      {
        q: "How do I create an event?",
        a: "Select the “+” button and choose “Add event”. Set a name, date, time, and location, then choose who is invited and how visible the event should be.",
      },
      {
        q: "Can I create an event straight from a chat?",
        a: "Yes. Type “/” in any chat to open the command menu and select “Event”. The first step asks for a name and date; the second shows the times when everyone in the chat is free — tap a suggested slot to fill in the start and end times, adjust them if you wish, and add a location. Once you confirm, an event card is posted directly into the chat, allowing everyone in the room to accept or decline.",
        shot: { src: "/help/event-from-chat.mp4", name: "event-from-chat.mp4", video: true },
      },
      {
        q: "How does confirming attendance work?",
        a: "Invitees receive a notification and may accept or decline directly from the event card, either within the chat or on the event itself. Accepting an invitation adds you to the event's group chat automatically.",
      },
      {
        q: "What happens if an event clashes with my schedule?",
        a: "Timetify identifies the overlap before saving and shows you precisely what conflicts. You may then choose to skip that particular occurrence or keep both events — nothing is ever double-booked without your knowledge.",
      },
    ],
  },
  {
    id: "chat",
    label: "Chat and snaps",
    items: [
      {
        q: "What are snaps?",
        a: "Snaps are brief photographs that you may send to a friend. They disappear after a set period, and are intended for the moment rather than as a permanent post.",
      },
      {
        q: "How does group chat work?",
        a: "Direct messages and group chats both appear in your chat list, ordered first by unread messages, then by who is currently free, and finally by most recent activity. Creating an event from within a chat keeps every response and update in that same conversation.",
      },
    ],
  },
  {
    id: "account",
    label: "Account and privacy",
    items: [
      {
        q: "Who can see my schedule?",
        a: "Only you, unless you choose to share it. You may set the visibility of each event individually — private (invitees only), friends only, or public — and friends can see only whether you are free or busy, never the details of an event, unless you have shared them directly.",
      },
      {
        q: "What should I do if I have forgotten my password?",
        a: "Select “Forgot your password?” on the sign-in screen, enter your email address, and follow the reset link that we send you.",
      },
    ],
  },
  {
    id: "agents",
    label: "AI agents",
    items: [
      {
        q: "Can I connect an AI agent to my schedule?",
        a: "Yes, though it is an advanced feature and entirely optional — nothing is connected until you choose to connect it. Open your Profile and expand “Connect an AI agent”. You may either generate an access token and paste it into your agent's configuration, or, for clients that are able to sign in themselves, give them the address https://timetify.net/mcp/v1/ and approve the request on the consent screen that follows.",
      },
      {
        q: "What can a connected agent see and do?",
        a: "Only what you permit, and only within your own account. You may grant access to your class schedule, your free and busy times, the times you share with friends, and your unread message count, together with the ability to create classes and events on your own calendar. An agent can never reach another person's information, the contents of your snaps or chat messages, or the ability to post or send messages on your behalf. Anything an agent wishes to create must first be returned to you as a preview and confirmed before it is saved.",
      },
      {
        q: "How do I disconnect an agent?",
        a: "Return to “Connect an AI agent” on your Profile. Tokens may be revoked individually, and applications you have signed in to may be disconnected; both take effect immediately. You may also narrow what an existing token is permitted to reach without replacing it. Should a token ever be exposed — pasted into a conversation, for example, or committed to a repository — revoke it and generate a fresh one.",
      },
      {
        q: "Why will my agent not connect?",
        a: "An agent running in the cloud cannot reach an address beginning “127.0.0.1” or “localhost”, as those refer to the machine the agent itself is running on rather than to yours; use https://timetify.net/mcp/v1/ instead. Please note also that most clients require such a connection to be added from their own settings, as a custom connector, and cannot be instructed to add one during a conversation.",
      },
    ],
  },
];
