// Class-name helpers for the shared button and field looks. Plain JS so
// Sheet.jsx keeps exporting only components (react-refresh).

// Shared button looks for pop-ups and forms. tone: primary (cobalt) | ink |
// outline | quiet | danger.
const BTN = {
  primary: "bg-cobalt text-white hover:bg-cobalt-dark",
  ink: "bg-ink text-sand hover:bg-black",
  outline: "border-[1.5px] border-ink text-ink hover:bg-ink-8",
  quiet: "bg-white text-ink shadow-float hover:bg-paper",
  danger: "bg-exam text-white hover:bg-exam-dark",
  "danger-outline": "border-[1.5px] border-exam text-exam hover:bg-exam-light",
};
export const btnClass = (tone = "primary", extra = "") =>
  `min-h-[44px] px-5 rounded-full text-[15px] font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${BTN[tone] || BTN.primary} ${extra}`;

// Form field look: white, line border, cobalt focus ring.
export const fieldClass = (extra = "") =>
  `w-full min-h-[44px] px-3.5 rounded-2xl bg-white border border-ink-15 text-base text-ink placeholder:text-ink-40 focus:outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/25 ${extra}`;

