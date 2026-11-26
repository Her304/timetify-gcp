import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { T, Icon, ProfileAvatar, Toggle } from "@/components/shared/brand";
import { EVENT_COLORS } from "@/components/shared/tokens";
import { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";
import ConflictSheet from "./ConflictSheet";
import EventColorPicker from "./EventColorPicker";

const NAME_MAX = 100;
const LOC_MAX = 200;
const WEEKDAYS = [
  ["MON", "Mon"], ["TUE", "Tue"], ["WED", "Wed"], ["THU", "Thu"], ["FRI", "Fri"], ["SAT", "Sat"], ["SUN", "Sun"],
];
const VISIBILITY_OPTIONS = [
  { value: "PRIVATE", label: "Private", hint: "People you invite see the details. Other friends just see that you're busy." },
  { value: "PUBLIC", label: "Friends", hint: "All your friends see the full event." },
];

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const Section = ({ title, aside, children }) => (
  <section className="flex flex-col gap-3 bg-white rounded-3xl shadow-float p-5">
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="t-display m-0 text-xl">{title}</h2>
      {aside && <span className="text-[13px] text-ink-60">{aside}</span>}
    </div>
    {children}
  </section>
);

const ToggleRow = ({ label, hint, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 min-h-[44px]">
    <span className="flex flex-col">
      <span className="text-[15px] font-semibold">{label}</span>
      {hint && <span className="text-[13px] text-ink-60">{hint}</span>}
    </span>
    <Toggle checked={checked} onChange={onChange} ariaLabel={label} />
  </div>
);

/** /add-event — plan a study session or any other event. */
export default function AddEventPage({ friendsList = [], currentUser, onCreated }) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [color, setColor] = useState(EVENT_COLORS[0].key);
  const [date, setDate] = useState(todayIso());
  const [startTime, setStartTime] = useState("18:00");
  const [endTime, setEndTime] = useState("20:00");
  const [location, setLocation] = useState("");
  const [isRepeating, setIsRepeating] = useState(false);
  const [repeatDays, setRepeatDays] = useState(() => new Set());
  const [selectedFriends, setSelectedFriends] = useState(() => new Set());
  const [query, setQuery] = useState("");
  const [visibility, setVisibility] = useState("PRIVATE");
  const [createChat, setCreateChat] = useState(true);
  const [allowJoinRequests, setAllowJoinRequests] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  // A 409 overlap and the choices made so far, so a re-submit carries them.
  // The creator resolves their own clash first, then acknowledges invitees'.
  const [conflictData, setConflictData] = useState(null); // { creator: [], invitee: [] }
  const [creatorResolution, setCreatorResolution] = useState(null); // skip | keep_both
  const [proceedInvitee, setProceedInvitee] = useState(false);

  const friends = useMemo(() => friendsList.map((f) => f.friend_details).filter(Boolean), [friendsList]);
  const filteredFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? friends.filter((f) => f.username.toLowerCase().includes(q)) : friends;
  }, [friends, query]);

  const toggleIn = (setter, v) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v); else next.add(v);
      return next;
    });

  const problem =
    !name.trim() ? "Give the event a name."
    : !date || !startTime || !endTime ? "Pick a date and times."
    : startTime >= endTime ? "The end time has to be after the start."
    : isRepeating && repeatDays.size === 0 ? "Pick at least one day to repeat on."
    : null;

  const submit = async (override = {}) => {
    if (submitting) return;
    if (problem) { setError(problem); return; }
    setSubmitting(true);
    setError(null);
    const resolution = override.conflict_resolution ?? creatorResolution;
    const proceed = override.proceed_invitee_conflicts ?? proceedInvitee;
    const payload = {
      name: name.trim(),
      color,
      date,
      start_time: startTime,
      end_time: endTime,
      location: location.trim(),
      is_repeating: isRepeating,
      repeat_days: isRepeating ? WEEKDAYS.map(([k]) => k).filter((k) => repeatDays.has(k)).join(",") : "",
      visibility,
      allow_join_requests: visibility === "PUBLIC" ? allowJoinRequests : false,
      invite_user_ids: Array.from(selectedFriends),
      create_chat: createChat,
      ...(resolution ? { conflict_resolution: resolution } : {}),
      ...(proceed ? { proceed_invitee_conflicts: true } : {}),
    };
    try {
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/events/`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "overlap") {
          setConflictData({
            creator: Array.isArray(data.creator_conflicts) ? data.creator_conflicts : [],
            invitee: Array.isArray(data.invitee_conflicts) ? data.invitee_conflicts : [],
          });
        } else if (data.detail === "not_friends") setError("Some of the people you picked aren't your friends.");
        else {
          const first = ["detail", "name", "date", "end_time", "repeat_days", "color", "location"].find((k) => data[k]);
          setError(first ? String(Array.isArray(data[first]) ? data[first][0] : data[first]) : "Couldn't create the event. Try again.");
        }
        setSubmitting(false);
        return;
      }
      onCreated && onCreated(data);
    } catch {
      setError("Couldn't reach Timetify. Check your connection and try again.");
      setSubmitting(false);
    }
  };

  // Back to the form; drop any half-made clash choices.
  const changeTiming = () => {
    setConflictData(null);
    setCreatorResolution(null);
    setProceedInvitee(false);
    setSubmitting(false);
  };

  const showCreatorSheet = !!conflictData && conflictData.creator.length > 0 && !creatorResolution;
  const showHostSheet = !!conflictData && !showCreatorSheet && conflictData.invitee.length > 0 && !proceedInvitee;

  return (
    <div className="max-w-[640px] mx-auto w-full box-border px-4 md:px-0 pt-3 md:pt-2 pb-28 md:pb-14 flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back" className="w-11 h-11 -ml-2 rounded-full inline-flex items-center justify-center text-ink hover:bg-ink-8">
          <Icon name="chevL" size={22} stroke={2} />
        </button>
        <h1 className="t-display m-0 text-[32px] md:text-[40px] leading-none">New event</h1>
      </div>

      <form
        noValidate
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        className="flex flex-col gap-4"
      >
        <Section title="What and when">
          <div>
            <FieldLabel htmlFor="ev-name">Name</FieldLabel>
            <input id="ev-name" value={name} onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))} placeholder="Study session" className={fieldClass()} />
          </div>
          <div>
            <span className="block text-sm font-semibold text-ink mb-1.5">Colour</span>
            <EventColorPicker value={color} onChange={setColor} />
          </div>
          <div>
            <FieldLabel htmlFor="ev-date">Date</FieldLabel>
            <input id="ev-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass()} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="ev-start">Starts</FieldLabel>
              <input id="ev-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={fieldClass("font-mono")} />
            </div>
            <div>
              <FieldLabel htmlFor="ev-end">Ends</FieldLabel>
              <input id="ev-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={fieldClass("font-mono")} />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="ev-loc">Where <span className="font-normal text-ink-60">(optional)</span></FieldLabel>
            <input id="ev-loc" value={location} onChange={(e) => setLocation(e.target.value.slice(0, LOC_MAX))} placeholder="Library, room 2" className={fieldClass()} />
          </div>
          <ToggleRow label="Repeat weekly" hint={isRepeating ? "On the days you pick" : "Just this once"} checked={isRepeating} onChange={setIsRepeating} />
          {isRepeating && (
            <div role="group" aria-label="Repeat on" className="flex flex-wrap gap-2">
              {WEEKDAYS.map(([k, label]) => {
                const on = repeatDays.has(k);
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleIn(setRepeatDays, k)}
                    className={`min-h-[44px] min-w-[52px] px-3 rounded-full text-[15px] font-semibold transition-colors ${on ? "bg-cobalt text-white" : "bg-white border border-ink-15 text-ink hover:bg-paper"}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </Section>

        <Section title="Invite friends" aside={selectedFriends.size ? `${selectedFriends.size} picked` : "Optional"}>
          {friends.length > 6 && (
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search friends"
              aria-label="Search friends"
              className={fieldClass()}
            />
          )}
          {filteredFriends.length === 0 ? (
            <p className="m-0 text-[15px] text-ink-60">{friends.length === 0 ? "No friends yet. Add some from the Feed." : "No one matches that."}</p>
          ) : (
            <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto">
              {filteredFriends.map((f) => {
                const on = selectedFriends.has(f.id);
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleIn(setSelectedFriends, f.id)}
                      className={`w-full min-h-[48px] flex items-center gap-2.5 pl-1.5 pr-3 rounded-full text-left transition-colors ${on ? "bg-cobalt-light ring-2 ring-cobalt" : "bg-paper hover:bg-chip"}`}
                    >
                      <ProfileAvatar profilePictureUrl={f.profile_picture_url} name={f.username.slice(0, 1).toUpperCase()} size={36} />
                      <span className="flex-1 min-w-0 truncate text-[15px]">{f.username}</span>
                      {on && <Icon name="check" size={18} stroke={2.4} color={T.cobalt} />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <ToggleRow label="Group chat" hint="A chat for everyone going" checked={createChat} onChange={setCreateChat} />
        </Section>

        <Section title="Who can see it">
          <div role="radiogroup" aria-label="Who can see it" className="flex flex-col gap-2">
            {VISIBILITY_OPTIONS.map((opt) => {
              const on = visibility === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setVisibility(opt.value)}
                  className={`flex items-start gap-3 p-3.5 rounded-2xl text-left transition-colors ${on ? "bg-cobalt-light ring-2 ring-cobalt" : "bg-paper hover:bg-chip"}`}
                >
                  <span className={`mt-0.5 w-5 h-5 rounded-full shrink-0 box-border ${on ? "border-[6px] border-cobalt bg-white" : "border-2 border-ink-40"}`} aria-hidden="true" />
                  <span className="flex flex-col">
                    <span className="text-[15px] font-semibold">{opt.label}</span>
                    <span className="text-[13px] text-ink-60">{opt.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {visibility === "PUBLIC" && (
            <ToggleRow label="Allow requests to join" hint="Friends can ask to come along" checked={allowJoinRequests} onChange={setAllowJoinRequests} />
          )}
        </Section>

        {error && (
          <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>
        )}

        <div className="flex gap-2.5">
          <button type="button" onClick={() => navigate(-1)} className={btnClass("outline")}>Cancel</button>
          <button type="submit" disabled={submitting} className={btnClass("primary", "flex-1")}>
            {submitting ? "Creating…" : "Create event"}
          </button>
        </div>
      </form>

      {showCreatorSheet && (
        <ConflictSheet
          variant="creator"
          conflicts={conflictData.creator}
          currentUserId={currentUser?.id}
          busy={submitting}
          onSkip={() => { setCreatorResolution("skip"); submit({ conflict_resolution: "skip" }); }}
          onKeepBoth={() => { setCreatorResolution("keep_both"); submit({ conflict_resolution: "keep_both" }); }}
          onChangeTiming={changeTiming}
          onClose={changeTiming}
        />
      )}
      {showHostSheet && (
        <ConflictSheet
          variant="host"
          conflicts={conflictData.invitee}
          currentUserId={currentUser?.id}
          busy={submitting}
          onLetDecide={() => { setProceedInvitee(true); submit({ proceed_invitee_conflicts: true }); }}
          onChangeTiming={changeTiming}
          onDelete={() => navigate(-1)}
          onClose={changeTiming}
        />
      )}
    </div>
  );
}
