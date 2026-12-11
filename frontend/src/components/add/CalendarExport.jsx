import { useState } from "react";
import { authenticatedFetch } from "@/utils/api";
import { T, Icon } from "@/components/shared/brand";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";

// Google can't take a file from a link (short of OAuth) — only through the
// import page on its desktop site.
const GOOGLE_IMPORT_URL = "https://calendar.google.com/calendar/r/settings/import";

// Phones/tablets: Google's app can't import files and its import page isn't
// usable there, so opening it would be a dead end.
const onTouchDevice = () => window.matchMedia?.("(pointer: coarse)").matches ?? false;

const REMINDER_OPTIONS = [
    [0, "No reminder"],
    [10, "10 min before"],
    [15, "15 min before"],
    [30, "30 min before"],
    [60, "1 hour before"],
    [1440, "1 day before"],
    [7 * 1440, "1 week before"],
    [14 * 1440, "2 weeks before"],
];

const requestCalendarFile = async ({ coursePks, include, reminders }) => {
    const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/courses/calendar-link/`, {
        method: "POST",
        body: JSON.stringify({
            course_pks: coursePks,
            tz: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
            ...(include ? { include } : {}),
            ...(reminders ? { reminders } : {}),
        }),
    });
    if (!res.ok) throw new Error(`calendar-link ${res.status}`);
    const { url } = await res.json();
    return url;
};

// "Add to your calendar" box on the Add page's success screen: a one-time
// .ics of the classes the upload just saved (course pks from finalize).
// `notExported` = exams/assignments saved as TBA or estimated, which the file
// leaves out (calendar_export._exportable) — said here so nobody hunts for them.
export default function CalendarExport({
    coursePks,
    notExported = 0,
    description = "Your classes, exams and due dates, in the calendar you already use.",
}) {
    const [busy, setBusy] = useState(null); // "apple" | "google" | null
    const [note, setNote] = useState(null); // { tone: "info" | "error", text }

    const openCalendarFile = async () => {
        const url = await requestCalendarFile({ coursePks });
        // A plain navigation, not fetch + blob: iOS only offers "Add to
        // Calendar" for a real response, and desktop browsers download
        // text/calendar without leaving the page.
        window.location.assign(`${import.meta.env.VITE_API_URL}${url}`);
    };

    const handleClick = async (kind) => {
        setNote(null);
        if (kind === "google") {
            if (onTouchDevice()) {
                setNote({ tone: "info", text: "Google Calendar’s app can’t import files. Open Timetify on a computer and choose Google Calendar there." });
                return;
            }
            // Before any await: after one, the click no longer counts as a user
            // gesture and the popup blocker eats the new tab.
            window.open(GOOGLE_IMPORT_URL, "_blank", "noopener");
        }
        setBusy(kind);
        try {
            await openCalendarFile();
            if (kind === "google") {
                setNote({ tone: "info", text: "On Google’s import page, pick the Timetify .ics file that just downloaded." });
            }
        } catch {
            setNote({ tone: "error", text: "Couldn’t make your calendar file. Try again in a moment." });
        } finally {
            setBusy(null);
        }
    };

    const btn = "flex-1 min-h-[48px] px-4 rounded-full border border-ink-15 bg-white text-ink text-[15px] font-semibold hover:bg-paper disabled:opacity-50";
    return (
        <div className="w-full mt-8 p-5 rounded-[22px] text-left bg-paper border border-ink-15">
            <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] text-ink-60">
                <Icon name="calendar" size={16} color={T.cobalt}/>
                Add to your calendar
            </div>
            <p className="m-0 mt-1.5 text-[15px] text-ink-60 leading-relaxed">
                {description}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 mt-4">
                <button type="button" onClick={() => handleClick("apple")} disabled={!!busy} className={btn}>
                    {busy === "apple" ? "Opening…" : "Apple Calendar"}
                </button>
                <button type="button" onClick={() => handleClick("google")} disabled={!!busy} className={btn}>
                    {busy === "google" ? "Opening…" : "Google Calendar"}
                </button>
            </div>
            <p className="m-0 mt-3 text-xs text-ink-60 leading-relaxed">
                Apple (and Outlook) open the file directly. Google only imports on a computer, so we download the file and open Google’s import page.
            </p>
            {notExported > 0 && (
                <p className="m-0 mt-2 text-xs text-ink-60 leading-relaxed">
                    {notExported} exam{notExported === 1 ? "" : "s"} or assignment{notExported === 1 ? "" : "s"} with a TBA or estimated date
                    {notExported === 1 ? " isn’t" : " aren’t"} in the file. {notExported === 1 ? "It’s" : "They’re"} still on Timetify; add the real date there once it’s out.
                </p>
            )}
            {note && (
                <p role="status" className={`m-0 mt-2 text-[13px] ${note.tone === "error" ? "text-exam-dark" : "text-ink"}`}>
                    {note.text}
                </p>
            )}
        </div>
    );
}

// Per-course export dialog from the profile archive. Its selected categories
// and reminders are embedded in the signed export link, so the `.ics` contains
// only this course's (and its lab/tutorial sections') requested events and
// calendar-native VALARMs. The server adds the sections.
export function CourseCalendarExportModal({ course, onClose }) {
    const [include, setInclude] = useState({ classes: true, exams: true, assignments: true });
    const [reminders, setReminders] = useState({ classes: 15, exams: 60, assignments: 60 });
    const [calendar, setCalendar] = useState("apple");
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState(null);

    if (!course) return null;
    const selectedCount = Object.values(include).filter(Boolean).length;
    const options = [
        { key: "classes", label: "Classes", hint: "Every meeting, with the room" },
        { key: "exams", label: "Exams", hint: "Ones with a date" },
        { key: "assignments", label: "Deadlines", hint: "Ones with a due date" },
    ];

    const handleExport = async () => {
        if (!selectedCount) return;
        setBusy(true);
        setNote(null);
        if (calendar === "google") {
            if (onTouchDevice()) {
                setBusy(false);
                setNote({ text: "Google Calendar only imports files on a computer. Use Apple Calendar here, or open Timetify on a computer." });
                return;
            }
            // Keep this before the await so a popup blocker recognises the tap.
            window.open(GOOGLE_IMPORT_URL, "_blank", "noopener");
        }
        try {
            const url = await requestCalendarFile({
                coursePks: [course.id],
                include,
                reminders,
            });
            window.location.assign(`${import.meta.env.VITE_API_URL}${url}`);
            if (calendar === "google") {
                setNote({ text: "The calendar file is downloading. Pick it on Google Calendar's import page." });
            }
        } catch {
            setNote({ error: true, text: "Couldn't make your calendar file. Try again in a moment." });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet eyebrow="Export to calendar" title={course.course_id} onClose={onClose} zIndex={70}>
            <div className="flex flex-col gap-5">
                <p className="m-0 text-[15px] text-ink-60">Pick what to add for this class. Nothing from your other courses is included.</p>

                <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
                    <legend className="text-sm font-semibold mb-2">What to include, and when to remind you</legend>
                    {options.map(({ key, label, hint }) => {
                        const enabled = include[key];
                        return (
                            <div key={key} className={`rounded-2xl p-3 flex items-center gap-3 ${enabled ? "bg-white shadow-float" : "bg-paper"}`}>
                                <button
                                    type="button"
                                    aria-pressed={enabled}
                                    aria-label={`Include ${label.toLowerCase()}`}
                                    onClick={() => setInclude((current) => ({ ...current, [key]: !current[key] }))}
                                    className={`w-11 h-11 rounded-full shrink-0 inline-flex items-center justify-center ${enabled ? "bg-cobalt text-white" : "bg-white border border-ink-15"}`}
                                >
                                    {enabled && <Icon name="check" size={18} stroke={2.4} />}
                                </button>
                                <div className="min-w-0 flex-1">
                                    <p className="m-0 text-[15px] font-semibold">{label}</p>
                                    <p className="m-0 text-[13px] text-ink-60">{hint}</p>
                                </div>
                                <select
                                    aria-label={`${label} reminder`}
                                    disabled={!enabled}
                                    value={reminders[key]}
                                    onChange={(event) => setReminders((current) => ({ ...current, [key]: Number(event.target.value) }))}
                                    className="max-w-[9.5rem] min-h-[40px] rounded-full px-3 text-[13px] bg-white border border-ink-15 text-ink outline-none focus:border-cobalt disabled:opacity-40"
                                >
                                    {REMINDER_OPTIONS.map(([minutes, labelText]) => <option key={minutes} value={minutes}>{labelText}</option>)}
                                </select>
                            </div>
                        );
                    })}
                </fieldset>

                <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
                    <legend className="text-sm font-semibold mb-2">Calendar</legend>
                    <div className="grid grid-cols-2 gap-2">
                        {[["apple", "Apple Calendar"], ["google", "Google Calendar"]].map(([tool, name]) => {
                            const active = calendar === tool;
                            return (
                                <button
                                    key={tool}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => setCalendar(tool)}
                                    className={`min-h-[48px] rounded-2xl px-3 text-[15px] font-semibold transition-colors ${active ? "bg-cobalt-light text-ink ring-2 ring-cobalt" : "bg-paper text-ink hover:bg-chip"}`}
                                >
                                    {name}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>

                {note && <p role="status" className={`m-0 text-[13px] ${note.error ? "text-exam-dark" : "text-ink-60"}`}>{note.text}</p>}

                <button type="button" onClick={handleExport} disabled={busy || !selectedCount} className={btnClass("primary", "w-full")}>
                    <Icon name="calendar" size={18} stroke={2} />
                    {busy ? "Exporting…" : `Export to ${calendar === "google" ? "Google" : "Apple"} Calendar`}
                </button>
                {!selectedCount && <p className="m-0 -mt-3 text-center text-[13px] text-exam-dark">Pick at least one thing to include.</p>}
            </div>
        </Sheet>
    );
}
