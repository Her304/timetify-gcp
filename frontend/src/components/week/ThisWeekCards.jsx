import { Icon, Marker, Lens, ProfileAvatar } from "@/components/shared/brand";
import { T } from "@/components/shared/tokens";
import { daysFrom, hhmm, weekdayShort } from "./dates";

const STRIPES = "repeating-linear-gradient(135deg, #FBF9F4 0 7px, #ECE6DA 7px 14px)";

const when = (item) => [weekdayShort(item.date), item.start != null ? hhmm(item.start) : null].filter(Boolean).join(" ");

const examLead = (item, now) => {
  const n = daysFrom(now, item.date);
  if (n === 0) return "Exam today";
  if (n === 1) return "Exam tomorrow";
  return `Exam in ${n} days`;
};

const dueLead = (item, now) => {
  const n = daysFrom(now, item.date);
  if (n === 0) return "Due today";
  if (n === 1) return "Due tomorrow";
  return `Due ${weekdayShort(item.date)}`;
};

// One card. `wide` = the desktop 2-column grid look (taller, left-aligned).
function Card({ tone, lead, leadIcon, title, meta, strike, onClick, wide }) {
  const tones = {
    invite: { background: T.marigold, color: T.ink },
    exam: { background: T.ink, color: T.sand },
    due: { background: T.due, color: "#fff" },
    skipped: { background: STRIPES, color: T.ink, border: `1.5px dashed ${T.ink15}` },
  };
  const Tagname = onClick ? "button" : "div";
  return (
    <Tagname
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`relative overflow-hidden box-border flex flex-col justify-between gap-2 text-left ${
        wide ? "rounded-[18px] p-3.5 min-h-[120px]" : "flex-[0_0_116px] h-[140px] rounded-2xl p-3"
      }`}
      style={tones[tone]}
    >
      <span className={`flex items-center gap-1.5 text-xs font-semibold ${tone === "skipped" ? "text-ink-60" : ""}`}>
        {leadIcon}
        {lead}
      </span>
      <span className="flex flex-col">
        <span className={`t-display leading-[1.05] ${wide ? "text-xl" : "text-[19px]"} ${strike ? "line-through" : ""}`}>{title}</span>
        {meta && <span className={`font-mono ${wide ? "text-xs" : "text-[11px]"} ${tone === "exam" ? "text-[#D9D3C7]" : tone === "skipped" ? "text-ink-60" : ""}`}>{meta}</span>}
      </span>
    </Tagname>
  );
}

export function PlanCard({ onClick, wide }) {
  if (wide) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="rounded-[18px] p-3.5 min-h-[120px] box-border flex flex-col justify-between gap-2 items-start text-left bg-white shadow-float"
      >
        <span className="w-9 h-9 rounded-full bg-cobalt text-white inline-flex items-center justify-center"><Icon name="plus" size={20} stroke={2} /></span>
        <span className="text-[15px] font-bold text-ink">Plan a study session</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex-[0_0_116px] h-[140px] box-border rounded-2xl p-3 flex flex-col justify-between items-center text-center bg-white shadow-float"
    >
      <span className="text-sm font-semibold leading-[1.25] text-ink">Plan a study session</span>
      <span className="w-10 h-10 rounded-full bg-cobalt text-white inline-flex items-center justify-center"><Icon name="plus" size={20} stroke={2} /></span>
    </button>
  );
}

export const InviteCard = ({ item, onOpen, wide }) => (
  <Card
    tone="invite"
    wide={wide}
    lead={item.from ? `Invite from ${item.from}` : "Invite"}
    leadIcon={<Lens size={12} color={T.ink} />}
    title={item.title}
    meta={when(item)}
    onClick={onOpen}
  />
);

export const ExamCard = ({ item, now, wide, onOpen }) => (
  <Card
    tone="exam"
    wide={wide}
    lead={examLead(item, now)}
    leadIcon={<Marker kind="exam" size={10} />}
    title={`${item.code} ${item.title}`}
    meta={when(item)}
    onClick={onOpen}
  />
);

export const DueCard = ({ item, now, wide, onOpen }) => (
  <Card
    tone="due"
    wide={wide}
    lead={dueLead(item, now)}
    leadIcon={<Marker kind="deadline" color="#fff" size={9} />}
    title={`${item.code} ${item.title}`}
    meta={item.start != null ? hhmm(item.start) : null}
    onClick={onOpen}
  />
);

export const SkippedCard = ({ item, wide }) => (
  <Card tone="skipped" wide={wide} lead="Skipped" title={item.title} meta={when(item)} strike />
);

// Phone: a horizontal strip of every card. Desktop uses the pieces directly
// in the side column.
export function ThisWeekStrip({ week, now, onPlan, onOpenEvent, onOpenCourse }) {
  return (
    <div className="flex gap-2.5 overflow-x-auto px-5 pb-1.5 -mb-1.5 snap-x">
      <PlanCard onClick={onPlan} />
      {week.invites.map((it) => <InviteCard key={it.key} item={it} onOpen={() => onOpenEvent(it)} />)}
      {week.exams.map((it) => <ExamCard key={it.key} item={it} now={now} onOpen={() => onOpenCourse(it)} />)}
      {week.skipped.map((it) => <SkippedCard key={it.key} item={it} />)}
      {week.due.map((it) => <DueCard key={it.key} item={it} now={now} onOpen={() => onOpenCourse(it)} />)}
    </div>
  );
}

// Desktop invite card with inline RSVP. The backend has accept/decline only.
export function InviteRsvp({ item, busy, onAccept, onDecline, onOpen }) {
  const meta = [
    `${when(item)}${item.end != null ? `–${hhmm(item.end)}` : ""}`,
    item.location,
    item.going > 1 ? `${item.going} going` : null,
  ].filter(Boolean).join(" · ");
  return (
    <section aria-label="Invite" className="bg-white rounded-3xl shadow-float p-[18px] flex flex-col gap-3">
      <button type="button" onClick={onOpen} className="flex items-center gap-3 text-left">
        <ProfileAvatar profilePictureUrl={item.raw.creator_profile_picture_url} name={(item.from || "?")[0].toUpperCase()} size={40} />
        <span className="flex flex-col min-w-0">
          <span className="text-sm text-ink-60">{item.from} invited you</span>
          <span className="t-display text-[22px] leading-[1.1]">{item.title}</span>
        </span>
      </button>
      <span className="font-mono text-xs text-ink-60">{meta}</span>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={onAccept} className="flex-1 min-h-[44px] rounded-full bg-cobalt text-white text-[15px] font-semibold hover:bg-cobalt-dark disabled:opacity-60">Yes</button>
        <button type="button" disabled={busy} onClick={onDecline} className="flex-1 min-h-[44px] rounded-full border border-ink-15 bg-white text-ink text-[15px] font-semibold hover:bg-paper disabled:opacity-60">No</button>
      </div>
    </section>
  );
}
