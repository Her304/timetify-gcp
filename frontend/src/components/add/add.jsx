import { useState, useEffect } from "react";
import { Icon } from "@/components/shared/brand";
import { COURSE_COLORS } from "@/components/shared/tokens";
import { courseColorMap } from "@/utils/course-colors";
import { useMyCourses } from "@/components/week/useScheduleData";
import { NavIcon } from "@/components/application/app-navigation/nav-icons";
import { AuthField, FormAlert } from "@/components/login/auth-ui";
import { Tag } from "@/components/week/week-ui";
import CalendarExport from "@/components/add/CalendarExport";
import { ChipButton, CloseIcon, DayPicker, FileIcon, HeaderIconButton, InfoIcon, ReviewRow, UploadCard, UploadIcon } from "./add-ui";

const AnalyzingAd = () => {
    useEffect(() => {
        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
            // AdSense not loaded (blocked or offline): the slot just stays empty.
        }
    }, []);
    return (
        <ins
            className="adsbygoogle"
            style={{ display: "block" }}
            data-ad-client="ca-pub-9825491172037028"
            data-ad-slot="5349227302"
            data-ad-format="auto"
            data-full-width-responsive="true"
        />
    );
};

// --- Refine merge helpers ------------------------------------------------
// After the user confirms a start date and asks the AI to refine, we get a
// fresh parse back. We MERGE it into what the user already has rather than
// replacing: keep every manual edit, only fill fields the user left blank
// (mostly dates the AI can now resolve) and append genuinely new items.
const _norm = (s) => String(s ?? "").trim().toLowerCase();

const fillBlanks = (target, src, keys) => {
    const merged = { ...target };
    for (const k of keys) {
        const cur = merged[k];
        const isBlank = cur == null || String(cur).trim() === "";
        const hasSrc = src[k] != null && String(src[k]).trim() !== "";
        if (isBlank && hasSrc) merged[k] = src[k];
    }
    return merged;
};

// Merge two item lists: for each existing item, find its match in the AI list
// (by isMatch) and fill blank fillKeys from it (then `after`, for rules
// fillBlanks can't express); then append unmatched AI items.
const mergeList = (existingArr, aiArr, isMatch, fillKeys, after = (m) => m) => {
    const ai = aiArr || [];
    const used = new Set();
    const out = (existingArr || []).map((item) => {
        const idx = ai.findIndex((a, i) => !used.has(i) && isMatch(a, item));
        if (idx === -1) return item;
        used.add(idx);
        return after(fillBlanks(item, ai[idx], fillKeys), ai[idx]);
    });
    ai.forEach((a, i) => { if (!used.has(i)) out.push(a); });
    return out;
};

const mergeRefinedCourses = (existing, refined) => {
    const ai = refined || [];
    return (existing || []).map((cur) => {
        const match =
            ai.find((r) => r.course_id && r.course_id === cur.course_id) ||
            ai.find((r) => _norm(r.course_name) === _norm(cur.course_name));
        if (!match) return cur;
        const merged = fillBlanks(cur, match, [
            "classroom", "start_time", "end_time", "rep_date", "start_date", "end_date", "term",
        ]);
        merged.weeks = mergeList(
            cur.weeks, match.weeks,
            (a, b) => a.week_number === b.week_number,
            ["week_topic", "week_date"],
        );
        merged.exams = mergeList(
            cur.exams, match.exams,
            (a, b) => _norm(a.exam_topic) === _norm(b.exam_topic),
            ["exam_date", "exam_details", "suggested_date", "suggestion_basis"],
            preferRealDate("exams"),
        );
        merged.assignments = mergeList(
            cur.assignments, match.assignments,
            (a, b) => _norm(a.assignment_topic) === _norm(b.assignment_topic),
            ["assignment_due", "assignment_detail", "recurrence", "recurrence_weekday", "suggested_date", "suggestion_basis"],
            preferRealDate("assignments"),
        );
        return merged;
    });
};

// --- Exams/assignments the outline gives no date for ----------------------
// These don't block saving. The review page asks "do u have the date?":
// yes → the student types it (a real date); no → we offer the AI's
// suggested_date, saved as an estimate (shown in-app, kept out of the
// calendar export); still no → saved as date TBA (null). `date_mode` is
// review-page state for where the student is in that question; finalize only
// reads the date + date_is_estimate.
const DATE_KEY = { exams: "exam_date", assignments: "assignment_due" };
const hasText = (v) => v != null && String(v).trim() !== "";
const isWeekly = (item) => _norm(item.recurrence) === "weekly";

// "confirmed" / "estimate" — has a date; "tba" — answered no all the way;
// "exact" — said yes, date not typed yet; "suggest" — said no, now deciding
// on our guess; "ask" — not answered.
const dateState = (type, item) => {
    if (hasText(item[DATE_KEY[type]])) return item.date_is_estimate ? "estimate" : "confirmed";
    return item.date_mode || "ask";
};

// Undated and not settled yet — what the bulk bar acts on. Weekly
// assignments are dated by their weekday instead.
const isUndecided = (type, item) =>
    !(type === "assignments" && isWeekly(item)) && ["ask", "suggest", "exact"].includes(dateState(type, item));

const withGuess = (type, item) =>
    ({ ...item, [DATE_KEY[type]]: item.suggested_date, date_is_estimate: true, date_mode: "estimate" });

// "no, i don't have it": our guess if there is one, else straight to TBA.
const declineExact = (item) => ({ ...item, date_mode: hasText(item.suggested_date) ? "suggest" : "tba" });

// A refine that finds a real date replaces an accepted estimate; a date the
// student typed is never touched (fillBlanks already skips it).
const preferRealDate = (type) => (merged, src) =>
    merged.date_is_estimate && hasText(src[DATE_KEY[type]])
        ? { ...merged, [DATE_KEY[type]]: src[DATE_KEY[type]], date_is_estimate: false, date_mode: "exact" }
        : merged;

// Unticked on the review page = not saved. LMS items use the sync's own
// lms_skip flag (the apply endpoint honours it); everything else uses `skip`,
// filtered out before finalize.
const isIncluded = (item) => !item.skip && !item.lms_skip;

// What finalize receives: unticked items and unticked weekly topics removed.
const withoutSkipped = (courses) => courses.map((c) => ({
    ...c,
    weeks: c.skip_weeks ? [] : (c.weeks || []),
    exams: (c.exams || []).filter((e) => !e.skip),
    assignments: (c.assignments || []).filter((a) => !a.skip),
}));

// "Thu 18 Feb" from a "YYYY-MM-DD" review date (parsed as a local date).
const reviewDate = (iso) => {
    if (!hasText(iso)) return "";
    const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
    if (!y || !m || !d) return String(iso);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

// The colour each reviewed course will get: its current one if it's already
// in your week (an LMS re-sync), else the next unused one in order.
const previewCourseColors = (existing, courses) => {
    const known = courseColorMap(existing);
    const fresh = {};
    let next = Object.keys(known).length;
    for (const c of courses) {
        if (!known[c.course_id] && !fresh[c.course_id]) {
            fresh[c.course_id] = COURSE_COLORS[next % COURSE_COLORS.length].bg;
            next += 1;
        }
    }
    return courses.map((c) => known[c.course_id] || fresh[c.course_id]);
};

// Exams/assignments the calendar export will leave out (TBA or estimated).
const countNotExported = (courses) => courses.reduce((n, c) =>
    n + (c.exams || []).filter((e) => !e.lms_skip && (!hasText(e.exam_date) || e.date_is_estimate)).length
      + (c.assignments || []).filter((a) => !a.lms_skip && !isWeekly(a) && (!hasText(a.assignment_due) || a.date_is_estimate)).length,
    0);

// /Add?lms_import=<id> — opened by the LMS sync extension.
const lmsImportIdFromUrl = () => new URLSearchParams(window.location.search).get("lms_import");

export default function Add({ addCourse, analyzeCourse, finalizeCourse, loadLmsImport, applyLmsImport, errors = {} }) {
    const [formData, setFormData] = useState({
        course_name: "",
        course_id: "",
        classroom: "",
        start_time: "",
        end_time: "",
        rep_date: "",
        start_date: "",
        end_date: "",
    });

    const [selectedFile, setSelectedFile] = useState(null);
    // Upload is the main path; "Add by hand" switches to the manual form.
    const [status, setStatus] = useState("upload");
    const [showHelp, setShowHelp] = useState(false);
    // An LMS import starts on the busy screen while its review payload loads.
    const [viewState, setViewState] = useState(() => lmsImportIdFromUrl() ? "analyzing" : "initial");
    // What the "analyzing" busy screen is actually doing: AI parse vs. saving to
    // the schedule. Manual add + finalize are saves; analyze/reparse/refine parse.
    const [busyKind, setBusyKind] = useState("parsing");
    const [analysisResult, setAnalysisResult] = useState(null);
    const [isSuccess, setIsSuccess] = useState(false);
    const [selectedDays, setSelectedDays] = useState([]);
    // null until the server reports it on the first analyze response.
    const [reparseRemaining, setReparseRemaining] = useState(null);
    const [reparseError, setReparseError] = useState(null);
    // Populated when finalize returns 400 {error: "overlap", ...}; drives the
    // dedicated conflict screen so the user doesn't have to hunt for a banner.
    const [overlapInfo, setOverlapInfo] = useState(null);
    // pks of the classes the last finalize created — what the success screen's
    // calendar export covers.
    const [savedCoursePks, setSavedCoursePks] = useState([]);
    // How many of the saved exams/assignments are TBA or estimated — the
    // calendar export leaves those out and says so.
    const [savedNotExported, setSavedNotExported] = useState(0);
    // Set when the page was opened by the LMS sync extension
    // (/Add?lms_import=<id>): the review shows what it read from the school's
    // LMS, and saving goes to the import's apply endpoint instead of finalize,
    // because each LMS course is its own class — finalize would make every
    // course after the first a section of it. See main/lms.py.
    // Existing courses, so the review can preview each new course's colour.
    const existingCourses = useMyCourses();
    const [lmsImport, setLmsImport] = useState(null);
    const [lmsError, setLmsError] = useState(null);

    useEffect(() => {
        const id = lmsImportIdFromUrl();
        if (!id || !loadLmsImport) return;
        let cancelled = false;
        loadLmsImport(id).then((res) => {
            if (cancelled) return;
            if (res.success && res.data.courses?.length) {
                setLmsImport({ id: res.data.id, host: res.data.host });
                setAnalysisResult({ courses: res.data.courses });
                setViewState("confirming");
            } else {
                setLmsError(res.status === 410
                    ? "That sync link expired. Run the sync again from your LMS."
                    : "Couldn't load that sync. Run it again from your LMS.");
                setViewState("initial");
            }
        });
        return () => { cancelled = true; };
    }, [loadLmsImport]);

    const leaveLmsImport = () => {
        setLmsImport(null);
        window.history.replaceState(null, "", window.location.pathname);
    };

    const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

    const handleDayToggle = (day, isSelected) => {
        if (isSelected) setSelectedDays([...selectedDays, day]);
        else setSelectedDays(selectedDays.filter((d) => d !== day));
    };

    // Picking or dropping a file starts reading it straight away.
    const analyzeFile = async (file) => {
        setSelectedFile(file);
        setBusyKind("parsing");
        setViewState("analyzing");
        setReparseError(null);
        const data = new FormData();
        data.append("course_outline", file);
        const result = await analyzeCourse(data);
        if (result && result.success) {
            setAnalysisResult(result.data);
            if (typeof result.data.reparse_remaining === "number") {
                setReparseRemaining(result.data.reparse_remaining);
            }
            setViewState("confirming");
        } else {
            setViewState("initial");
        }
    };

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        {
            const formattedData = { ...formData, rep_date: selectedDays.join(",") };
            setBusyKind("saving");
            setViewState("analyzing");
            const result = await addCourse(formattedData);
            if (result && result.success) {
                setIsSuccess(true);
            } else {
                setViewState("initial");
            }
        }
    };

    const handleReparse = async () => {
        if (!selectedFile) {
            setReparseError("Can't read it again. Upload the file again to start over.");
            return;
        }
        if (reparseRemaining !== null && reparseRemaining <= 0) return;
        setReparseError(null);
        setBusyKind("parsing");
        setViewState("analyzing");
        const data = new FormData();
        data.append("course_outline", selectedFile);
        data.append("is_reparse", "true");
        const result = await analyzeCourse(data);
        if (result && result.success) {
            setAnalysisResult(result.data);
            if (typeof result.data.reparse_remaining === "number") {
                setReparseRemaining(result.data.reparse_remaining);
            }
            setViewState("confirming");
        } else if (result && result.rateLimited) {
            setReparseRemaining(0);
            setReparseError(result.data?.details || "You've used today's re-reads.");
            setViewState("confirming");
        } else {
            setReparseError("That didn't work. Try again in a moment.");
            setViewState("confirming");
        }
    };

    // Re-run the AI with the start date the user confirmed, so week-relative
    // deadlines resolve to real dates. Result is MERGED into current edits.
    const handleRefine = async () => {
        if (!selectedFile) {
            setReparseError("Can't refine. Upload the file again to start over.");
            return;
        }
        if (reparseRemaining !== null && reparseRemaining <= 0) return;
        const anchor = analysisResult.courses.find((c) => c.start_date && String(c.start_date).trim());
        if (!anchor) {
            setReparseError("Add the term's start date first, then refine to fill in deadlines.");
            return;
        }
        setReparseError(null);
        const prevCourses = analysisResult.courses;
        setBusyKind("parsing");
        setViewState("analyzing");
        const data = new FormData();
        data.append("course_outline", selectedFile);
        data.append("is_reparse", "true");
        data.append("context", JSON.stringify({
            start_date: anchor.start_date,
            end_date: anchor.end_date || null,
        }));
        const result = await analyzeCourse(data);
        if (result && result.success) {
            const merged = mergeRefinedCourses(prevCourses, result.data.courses);
            setAnalysisResult({ ...result.data, courses: merged });
            if (typeof result.data.reparse_remaining === "number") {
                setReparseRemaining(result.data.reparse_remaining);
            }
            setViewState("editing");
        } else if (result && result.rateLimited) {
            setReparseRemaining(0);
            setReparseError(result.data?.details || "You've used today's re-reads.");
            setViewState("editing");
        } else {
            setReparseError("Refining didn't work. Try again in a moment.");
            setViewState("editing");
        }
    };

    const handleFinalize = async () => {
        setBusyKind("saving");
        setViewState("analyzing");
        // LMS imports carry lms_skip through to apply; uploads drop unticked
        // items here.
        const courses = lmsImport ? analysisResult.courses : withoutSkipped(analysisResult.courses);
        const result = lmsImport
            ? await applyLmsImport(lmsImport.id, courses)
            : await finalizeCourse(courses);
        if (result && result.success) {
            setSavedCoursePks(result.data?.course_pks || []);
            setSavedNotExported(countNotExported(courses));
            setIsSuccess(true);
        } else if (result && result.data && result.data.error === "overlap") {
            setOverlapInfo(result.data);
            setViewState("overlap");
        } else {
            setViewState("confirming");
        }
    };

    // From the "ur all set" screen: clear everything and return to the start so
    // the user can add another class in the same mode without a page reload.
    const handleAddAnother = () => {
        leaveLmsImport();
        setIsSuccess(false);
        setViewState("initial");
        setAnalysisResult(null);
        setSelectedFile(null);
        setSelectedDays([]);
        setOverlapInfo(null);
        setReparseError(null);
        setSavedCoursePks([]);
        setSavedNotExported(0);
        setFormData({
            course_name: "",
            course_id: "",
            classroom: "",
            start_time: "",
            end_time: "",
            rep_date: "",
            start_date: "",
            end_date: "",
        });
    };

    const handleUpdateCourse = (courseIndex, field, value) => {
        const newResult = { ...analysisResult };
        newResult.courses[courseIndex][field] = value;
        setAnalysisResult(newResult);
    };

    const handleUpdateItem = (courseIndex, type, itemIndex, field, value) => {
        const newResult = { ...analysisResult };
        newResult.courses[courseIndex][type][itemIndex][field] = value;
        setAnalysisResult(newResult);
    };

    // Merge a patch into one exam/assignment — the date question's answers
    // set the date, date_is_estimate and date_mode together.
    const patchItem = (courseIndex, type, itemIndex, patch) => {
        const newResult = { ...analysisResult };
        const list = newResult.courses[courseIndex][type];
        list[itemIndex] = { ...list[itemIndex], ...patch };
        setAnalysisResult(newResult);
    };

    // Bulk bar: settle every undated item at once — take each suggestion there
    // is (items without one stay as they are), or mark them all TBA.
    const handleBulkDates = (useGuesses) => {
        const settle = (type) => (item) => {
            if (!isUndecided(type, item)) return item;
            if (!useGuesses) return { ...item, date_mode: "tba" };
            return hasText(item.suggested_date) ? withGuess(type, item) : item;
        };
        setAnalysisResult({
            ...analysisResult,
            courses: analysisResult.courses.map((c) => ({
                ...c,
                exams: (c.exams || []).map(settle("exams")),
                assignments: (c.assignments || []).map(settle("assignments")),
            })),
        });
    };

    const handleRemoveItem = (courseIndex, type, itemIndex) => {
        const newResult = { ...analysisResult };
        newResult.courses[courseIndex][type].splice(itemIndex, 1);
        setAnalysisResult(newResult);
    };

    const handleAddItem = (courseIndex, type) => {
        const newResult = { ...analysisResult };
        const newItem = type === 'weeks'
            ? { week_number: newResult.courses[courseIndex].weeks.length + 1, week_topic: "" }
            // A student-added item wasn't missing from the outline, so skip the
            // question and show the date field (left blank, it saves as TBA).
            : type === 'exams'
            ? { exam_topic: "", exam_date: "", date_mode: "exact" }
            : { assignment_topic: "", assignment_detail: "", assignment_due: "", date_mode: "exact" };
        newResult.courses[courseIndex][type].push(newItem);
        setAnalysisResult(newResult);
    };

    const handleRemoveCourse = (courseIndex) => {
        const newResult = { ...analysisResult };
        newResult.courses.splice(courseIndex, 1);
        setAnalysisResult(newResult);
        if (newResult.courses.length === 0) setViewState("initial");
    };

    // Used from the overlap screen: drop the offending incoming course by id
    // and return to the review/confirming page so the user can re-finalize.
    const handleRemoveCourseById = (courseId) => {
        const newResult = { ...analysisResult };
        newResult.courses = newResult.courses.filter((c) => c.course_id !== courseId);
        setAnalysisResult(newResult);
        setOverlapInfo(null);
        if (newResult.courses.length === 0) setViewState("initial");
        else setViewState("confirming");
    };

    // ── Shared bits ──────────────────────────────────────────────────────────
    const page = (children, { width = "max-w-[860px]", gap = "gap-5" } = {}) => (
        <div className={`${width} mx-auto w-full box-border px-4 md:px-8 pt-6 md:pt-4 pb-32 md:pb-14 flex flex-col ${gap}`}>
            {children}
        </div>
    );
    const primaryBtn = "min-h-[48px] px-5 rounded-full bg-cobalt text-white text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-cobalt-dark disabled:opacity-50 disabled:cursor-not-allowed";
    const outlineBtn = "min-h-[48px] px-5 rounded-full border-[1.5px] border-ink text-ink text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-ink-8";
    const quietBtn = "min-h-[44px] px-4 rounded-full border border-ink-15 bg-white text-ink text-[15px] font-semibold inline-flex items-center justify-center gap-2 hover:bg-paper disabled:opacity-50 disabled:cursor-not-allowed";
    const linkBtn = "text-[13px] font-semibold text-cobalt hover:text-ink";
    const fieldCls = "min-h-[44px] box-border px-3 rounded-xl border-[1.5px] border-ink-15 bg-white text-ink text-[15px] outline-none focus:border-cobalt focus:ring-2 focus:ring-cobalt/20";

    // ── Saved ────────────────────────────────────────────────────────────────
    if (isSuccess) {
        const fromUpload = status === "upload";
        return page(
            <div className="bg-white rounded-[28px] shadow-float px-6 py-10 sm:px-12 sm:py-12 flex flex-col items-center text-center">
                <span className="w-[72px] h-[72px] rounded-full bg-cobalt text-white inline-flex items-center justify-center shadow-fab mb-6">
                    <Icon name="check" size={36} stroke={2.6} />
                </span>
                <h1 className="t-display m-0 text-[44px] sm:text-[56px] leading-none">You’re all set.</h1>
                <p className="m-0 mt-4 text-base text-ink-60 max-w-sm leading-relaxed">
                    Your week has been updated. Take a look, or add another course.
                </p>
                {fromUpload && savedCoursePks.length > 0 && (
                    <CalendarExport
                        coursePks={savedCoursePks}
                        notExported={savedNotExported}
                        description={lmsImport
                            ? "Your classes, exams and due dates from your LMS, in the calendar you already use."
                            : "Your classes, exams and due dates from this syllabus, in the calendar you already use."}
                    />
                )}
                <div className="flex flex-col sm:flex-row gap-3 w-full mt-8">
                    <button type="button" onClick={() => { window.location.href = "/"; }} className={`${primaryBtn} flex-1`}>
                        <NavIcon name="week" size={18} /> Go to my schedule
                    </button>
                    <button type="button" onClick={handleAddAnother} className={`${outlineBtn} flex-1`}>
                        <Icon name="plus" size={16} stroke={2.4} /> Add another course
                    </button>
                </div>
            </div>,
            { width: "max-w-[640px]" },
        );
    }

    // ── Reading / saving ─────────────────────────────────────────────────────
    if (viewState === "analyzing") {
        const saving = busyKind === "saving";
        return page(
            <>
                <div className="bg-white rounded-[28px] shadow-float text-center flex flex-col items-center gap-6 px-6 py-12" role="status" aria-live="polite">
                    <div className="relative w-20 h-20">
                        <div className="absolute inset-0 border-4 border-chip rounded-full" />
                        <div className="absolute inset-0 border-4 border-cobalt border-t-transparent rounded-full animate-spin" />
                        <div className="absolute inset-0 flex items-center justify-center text-cobalt">
                            {saving ? <Icon name="check" size={28} stroke={2.4} /> : <FileIcon size={28} />}
                        </div>
                    </div>
                    <div className="flex flex-col gap-2">
                        <h1 className="t-display m-0 text-[32px] leading-none">
                            {saving ? (status === "upload" ? "Saving your classes…" : "Saving your class…") : "Reading your syllabus…"}
                        </h1>
                        <p className="m-0 text-[15px] text-ink-60">
                            {saving ? "Adding them to your week." : selectedFile ? `${selectedFile.name} · this takes about a minute.` : "This takes about a minute."}
                        </p>
                    </div>
                </div>
                {!saving && <AnalyzingAd />}
            </>,
        );
    }

    // ── Clash ────────────────────────────────────────────────────────────────
    if (viewState === "overlap" && overlapInfo) {
        const a = overlapInfo.a || {};
        const b = overlapInfo.b || {};
        const incomingIds = (analysisResult?.courses || []).map((c) => c.course_id);
        const aIsIncoming = a.source === "incoming" && incomingIds.includes(a.course_id);
        const bIsIncoming = b.source === "incoming" && incomingIds.includes(b.course_id);
        const formatDays = (str) => (str ? String(str).split(",").map((d) => d.trim().slice(0, 3)).join(", ") : "—");
        const clashCard = (c, isExisting) => (
            <div className={`flex flex-col gap-3 p-5 rounded-[22px] h-full ${isExisting ? "bg-paper border border-ink-15" : "bg-white border-2 border-exam"}`}>
                <div className="flex items-center gap-2 flex-wrap">
                    <Tag tone={isExisting ? "neutral" : "exam"}>{isExisting ? "Already in your week" : "New, from this upload"}</Tag>
                    <span className="font-mono text-xs text-ink-60">{c.course_id || "—"}</span>
                </div>
                <h2 className="t-display m-0 text-2xl leading-tight">{c.course_name || c.course_id || "Untitled"}</h2>
                <p className="m-0 mt-auto font-mono text-sm text-ink">{formatDays(c.rep_date)} · {c.start_time || "—"}–{c.end_time || "—"}</p>
                {c.classroom && <p className="m-0 text-sm text-ink-60 truncate" title={c.classroom}>Room {c.classroom}</p>}
            </div>
        );
        return page(
            <>
                <div className="flex flex-col gap-2">
                    <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.08em] text-exam-dark">
                        <Icon name="info" size={16} stroke={2} /> Schedule clash
                    </span>
                    <h1 className="t-display m-0 text-[40px] md:text-[48px] leading-none">Two classes, one slot.</h1>
                    <p className="m-0 text-base text-ink-60 max-w-lg">
                        Both meet {overlapInfo.day ? overlapInfo.day : "on the same day"} at {a.start_time || "—"}–{a.end_time || "—"}
                        {(a.start_time !== b.start_time || a.end_time !== b.end_time) && <> and {b.start_time}–{b.end_time}</>}.
                        Keep one, or go back and fix the times.
                    </p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                    {clashCard(a, a.source === "existing")}
                    {clashCard(b, b.source === "existing")}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                    <button type="button" onClick={() => { setOverlapInfo(null); setViewState("confirming"); }} className={`${primaryBtn} flex-1`}>
                        <Icon name="chevL" size={18} stroke={2} /> Go back and edit
                    </button>
                    {aIsIncoming && (
                        <button type="button" onClick={() => handleRemoveCourseById(a.course_id)} className={`${outlineBtn} flex-1`}>
                            <Icon name="trash" size={16} /> Drop {a.course_id}
                        </button>
                    )}
                    {bIsIncoming && (
                        <button type="button" onClick={() => handleRemoveCourseById(b.course_id)} className={`${outlineBtn} flex-1`}>
                            <Icon name="trash" size={16} /> Drop {b.course_id}
                        </button>
                    )}
                </div>
            </>,
        );
    }

    // ── Review ───────────────────────────────────────────────────────────────
    if (viewState === "confirming" || viewState === "editing") {
        const isEdit = viewState === "editing";
        // Critical fields that, when blank, would produce an unusable schedule.
        const missingFieldsByCourse = analysisResult.courses.map((c) => {
            const out = [];
            if (c.lms_existing) return out;
            if (!c.rep_date || !String(c.rep_date).trim()) out.push("days");
            if (!c.start_time || !String(c.start_time).trim()) out.push("start time");
            if (!c.end_time || !String(c.end_time).trim()) out.push("end time");
            if (!c.classroom || !String(c.classroom).trim()) out.push("room");
            if (!c.start_date || !String(c.start_date).trim()) out.push("term start");
            if (!c.end_date || !String(c.end_date).trim()) out.push("term end");
            return out;
        });
        const anyMissingFields = missingFieldsByCourse.some((m) => m.length > 0);
        // Undated exams/assignments don't block saving (see dateState) — only a
        // weekly assignment with no weekday does, since finalize can't expand
        // it into weekly deadlines without one.
        const weekdayName = (v) => days.find((d) => _norm(d) === _norm(v)) || "";
        const weekdayMissing = (a) => !weekdayName(a.recurrence_weekday);
        const anyMissingWeekday = analysisResult.courses.some((c) =>
            (c.assignments || []).some((a) => isIncluded(a) && isWeekly(a) && weekdayMissing(a)));
        const anyMissing = anyMissingFields || anyMissingWeekday;
        const undated = analysisResult.courses.flatMap((c) => [
            ...(c.exams || []).filter((e) => isIncluded(e) && isUndecided("exams", e)),
            ...(c.assignments || []).filter((a) => isIncluded(a) && isUndecided("assignments", a)),
        ]);
        const guessable = undated.filter((it) => hasText(it.suggested_date)).length;
        const estimated = analysisResult.courses.reduce((n, c) =>
            n + [...(c.exams || []), ...(c.assignments || [])].filter((i) => isIncluded(i) && i.date_is_estimate).length, 0);

        // Ticked / total across every checklist row (each weekly-topics group is one row).
        let total = 0;
        let ticked = 0;
        analysisResult.courses.forEach((c) => {
            [...(c.exams || []), ...(c.assignments || [])].forEach((i) => { total += 1; if (isIncluded(i)) ticked += 1; });
            if ((c.weeks || []).length) { total += 1; if (!c.skip_weeks) ticked += 1; }
        });

        const toggleItem = (cIdx, type, idx, on) =>
            patchItem(cIdx, type, idx, lmsImport ? { lms_skip: !on } : { skip: !on });

        // LMS sync: where an item came from, why the double-check did what it
        // did, and a link to it in MyLS. Unticking skips it.
        const SOURCE_LABEL = { myls: "MyLS", outline: "Outline", both: "MyLS + outline", registrar: "Official schedule" };
        const renderLmsMeta = (item) => {
            if (!lmsImport || !item.lms_source) return null;
            return (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Tag>{SOURCE_LABEL[item.lms_source] || SOURCE_LABEL.outline}</Tag>
                    {item.lms_note && <span className="text-ink-60">{item.lms_note}</span>}
                    {item.lms_url && /^https:\/\//.test(item.lms_url) && (
                        <a href={item.lms_url} target="_blank" rel="noopener noreferrer" className={linkBtn}>Open in MyLS</a>
                    )}
                </div>
            );
        };

        // Edit-mode date controls for an exam / one-off assignment: the "do you
        // have the date?" question, our guess, or a date field.
        const renderDateEditor = (cIdx, type, idx, item, extra) => {
            const key = DATE_KEY[type];
            const state = dateState(type, item);
            const set = (patch) => patchItem(cIdx, type, idx, patch);
            const guess = hasText(item.suggested_date);
            const row = (children) => <div className="flex gap-2.5 items-center flex-wrap">{children}</div>;
            if (state === "confirmed" || state === "exact") return row(<>
                <input type="date" aria-label="Date" className={fieldCls} value={item[key] || ""}
                    onChange={(e) => set({ [key]: e.target.value, date_is_estimate: false, date_mode: "exact" })} />
                {state === "exact" && <button type="button" onClick={() => set(declineExact(item))} className={linkBtn}>Don’t know it yet</button>}
                {extra}
            </>);
            if (state === "estimate") return row(<>
                <span className="font-mono text-sm">{reviewDate(item[key])}</span>
                <Tag tone="guess">Guess</Tag>
                <button type="button" onClick={() => set({ [key]: "", date_is_estimate: false, date_mode: "exact" })} className={linkBtn}>I have the exact date</button>
                <button type="button" onClick={() => set({ [key]: "", date_is_estimate: false, date_mode: "tba" })} className={linkBtn}>Leave it TBA</button>
                {extra}
            </>);
            if (state === "tba") return row(<>
                <Tag>Date TBA</Tag>
                <button type="button" onClick={() => set({ date_mode: "exact" })} className={linkBtn}>Add a date</button>
                {guess && <button type="button" onClick={() => set(withGuess(type, item))} className={linkBtn}>Use our guess ({reviewDate(item.suggested_date)})</button>}
                {extra}
            </>);
            // "ask" / "suggest": the question itself.
            return (
                <div className="rounded-2xl bg-white border border-marigold p-3 flex flex-col gap-2">
                    {state === "ask" ? (
                        <p className="m-0 text-sm text-ink">The syllabus doesn’t give a date for this. Do you have it?</p>
                    ) : (
                        <>
                            <p className="m-0 text-sm text-ink">
                                Our best guess: <b className="font-mono">{reviewDate(item.suggested_date)}</b>
                                {hasText(item.suggestion_basis) && <span className="text-ink-60"> ({item.suggestion_basis})</span>}. Use it?
                            </p>
                            <p className="m-0 text-xs text-ink-60">It shows as an estimate and stays out of your calendar export.</p>
                        </>
                    )}
                    <div className="flex gap-2 items-center flex-wrap">
                        {state === "ask" ? (
                            <>
                                <button type="button" onClick={() => set({ date_mode: "exact" })} className={`${quietBtn} !bg-ink !text-sand !border-ink`}>Yes, I have it</button>
                                <button type="button" onClick={() => set(declineExact(item))} className={quietBtn}>No</button>
                            </>
                        ) : (
                            <>
                                <button type="button" onClick={() => set(withGuess(type, item))} className={`${quietBtn} !bg-ink !text-sand !border-ink`}>Use this date</button>
                                <button type="button" onClick={() => set({ date_mode: "tba" })} className={quietBtn}>No, leave it TBA</button>
                            </>
                        )}
                        {extra}
                    </div>
                </div>
            );
        };

        // One-line date + tag for a row in view mode.
        const itemMeta = (type, item) => {
            const key = DATE_KEY[type];
            if (type === "assignments" && isWeekly(item)) {
                return weekdayMissing(item) ? "Weekly · pick a day" : `Every ${weekdayName(item.recurrence_weekday)}`;
            }
            if (!hasText(item[key])) return "No date";
            return `${type === "assignments" ? "Due " : ""}${reviewDate(item[key])}`;
        };
        const itemTag = (type, item) => {
            if (!isIncluded(item)) return { tone: "neutral", text: "Not added" };
            if (type === "assignments" && isWeekly(item)) return weekdayMissing(item) ? { tone: "exam", text: "Needs a day" } : { tone: "due", text: "Weekly" };
            const state = dateState(type, item);
            if (state === "estimate") return { tone: "guess", text: "Guess" };
            if (state !== "confirmed") return { tone: "neutral", text: state === "tba" ? "TBA" : "No date" };
            return type === "exams" ? { tone: "exam", text: "Exam" } : null;
        };
        const itemNote = (type, item) => {
            // Weekly assignments are dated by their weekday, not a date.
            if (!isIncluded(item) || (type === "assignments" && isWeekly(item))) return null;
            const state = dateState(type, item);
            if (state === "estimate" && hasText(item.suggestion_basis)) return item.suggestion_basis;
            if (state === "ask" || state === "suggest") return hasText(item.suggested_date) ? "We have a guess. Tap Edit to check it." : "Not in the syllabus. Tap Edit if you know it.";
            return null;
        };

        const previewColors = previewCourseColors(existingCourses, analysisResult.courses);

        const canReparse = !!selectedFile && (reparseRemaining === null || reparseRemaining > 0);
        const sourceLine = lmsImport
            ? `From ${lmsImport.host}`
            : selectedFile ? selectedFile.name : null;

        return page(
            <>
                {/* Header: close, then edit / replace file */}
                <div className="flex items-center justify-between">
                    <button
                        type="button"
                        aria-label="Cancel and close"
                        onClick={() => { leaveLmsImport(); setViewState("initial"); }}
                        className="w-11 h-11 rounded-full bg-white text-ink shadow-float inline-flex items-center justify-center hover:bg-paper"
                    >
                        <CloseIcon />
                    </button>
                    <div className="flex gap-0.5 p-0.5 rounded-full bg-white shadow-float">
                        <HeaderIconButton label={isEdit ? "Done editing" : "Edit details"} pressed={isEdit} onClick={() => setViewState(isEdit ? "confirming" : "editing")}>
                            <Icon name={isEdit ? "check" : "edit"} size={20} stroke={2} />
                        </HeaderIconButton>
                        {!lmsImport && (
                            <HeaderIconButton label="Replace file" onClick={handleAddAnother}>
                                <UploadIcon size={20} />
                            </HeaderIconButton>
                        )}
                    </div>
                </div>

                <div className="flex flex-col gap-1">
                    <span className="font-mono text-xs uppercase tracking-[0.06em] text-ink-60">
                        {lmsImport ? `From ${lmsImport.host}` : "Check what we found"} · {analysisResult.courses.length} class{analysisResult.courses.length === 1 ? "" : "es"}
                    </span>
                    <h1 className="t-display m-0 text-[32px] md:text-[44px] leading-none">{isEdit ? "Fix anything that’s off." : "Look right?"}</h1>
                </div>

                {/* File line + what needs a look */}
                {sourceLine && (
                    <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3.5 items-start">
                        <span className="pt-0.5 text-cobalt"><FileIcon /></span>
                        <div className="flex flex-col gap-0.5">
                            <span className="text-base font-semibold text-cobalt break-all">{sourceLine}</span>
                            <span className="text-[13px] text-ink-60">{total} item{total === 1 ? "" : "s"} found · we read it, you check it</span>
                        </div>
                    </div>
                )}
                {(undated.length > 0 || estimated > 0) && (
                    <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-3.5 items-start">
                        <span className="pt-0.5 text-ink-60"><InfoIcon /></span>
                        <div className="flex flex-col gap-2">
                            <div className="flex flex-col gap-0.5">
                                <span className="text-base">{undated.length + estimated === 1 ? "1 item needs" : `${undated.length + estimated} items need`} a look</span>
                                <span className="text-[13px] text-ink-60">
                                    {[estimated && `${estimated} guessed date${estimated === 1 ? "" : "s"}`, undated.length && `${undated.length} date${undated.length === 1 ? "" : "s"} not in the syllabus`].filter(Boolean).join(", ")}.
                                    {" "}Anything left without a date is saved as TBA and you can add it later.
                                </span>
                            </div>
                            {undated.length > 0 && (
                                <div className="flex gap-2 flex-wrap">
                                    {guessable > 0 && (
                                        <button type="button" onClick={() => handleBulkDates(true)} className={`${quietBtn} !bg-ink !text-sand !border-ink`}>
                                            Use our {guessable} suggested date{guessable === 1 ? "" : "s"}
                                        </button>
                                    )}
                                    <button type="button" onClick={() => handleBulkDates(false)} className={quietBtn}>
                                        Leave {undated.length === 1 ? "it" : "them all"} TBA
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Re-read tools (uploads only) */}
                {selectedFile && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button type="button" onClick={handleRefine} disabled={!canReparse} className={quietBtn}>
                            <Icon name="calendar" size={16} stroke={2} /> Refine with my dates
                        </button>
                        <button type="button" onClick={handleReparse} disabled={!canReparse} className={quietBtn}>
                            <Icon name="bolt" size={16} stroke={2} />
                            {reparseRemaining === 0 ? "No re-reads left today" : reparseRemaining === null ? "Read it again" : `Read it again (${reparseRemaining} left today)`}
                        </button>
                    </div>
                )}
                {reparseError && <FormAlert>{reparseError}</FormAlert>}
                {anyMissing && (
                    <FormAlert>
                        {anyMissingFields && "Some details are missing (marked below). Tap Edit to add them, or read the syllabus again. "}
                        {anyMissingWeekday && "A weekly assignment needs the day it’s due. Tap Edit to pick it, or make it a one-off."}
                    </FormAlert>
                )}

                {/* Courses */}
                <div className="flex flex-col gap-8">
                    {analysisResult.courses.map((course, cIdx) => {
                        const missing = missingFieldsByCourse[cIdx];
                        const weeks = course.weeks || [];
                        const weekNums = weeks.map((w) => Number(w.week_number)).filter(Boolean);
                        const sched = [course.rep_date && String(course.rep_date).split(",").map((d) => d.trim().slice(0, 3)).join(", "), course.start_time && course.end_time && `${course.start_time}–${course.end_time}`].filter(Boolean).join(" · ");
                        return (
                            <section key={cIdx} className="flex flex-col gap-3" aria-label={`${course.course_id} ${course.course_name || ""}`}>
                                <div className="grid grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3.5 items-start">
                                    <span className="pt-2"><span className="block w-5 h-5 rounded-[5px]" style={{ background: previewColors[cIdx] }} /></span>
                                    <div className="flex flex-col gap-0.5 min-w-0">
                                        <span className="text-[26px] leading-[1.15]">
                                            {course.course_id}{course.course_name ? ` · ${course.course_name}` : ""}{course.is_lab ? " (lab)" : ""}
                                        </span>
                                        {!isEdit && (
                                            <>
                                                <span className="text-[15px]">{sched || <span className="text-exam-dark">Meeting times missing</span>}</span>
                                                <span className="text-[15px] text-ink-60">
                                                    {[course.classroom && `Room ${course.classroom}`, course.term].filter(Boolean).join(" · ")}
                                                    {missing.length > 0 && <span className="text-exam-dark">{course.classroom || course.term ? " · " : ""}Missing: {missing.join(", ")}</span>}
                                                </span>
                                            </>
                                        )}
                                        {lmsImport && course.is_main && (
                                            <span className="text-[13px] text-ink-60">
                                                {course.lms_kind === "registrar"
                                                    ? "Final exam from the official exam schedule."
                                                    : course.lms_existing
                                                    ? "Already in your week. Only new and moved due dates get saved."
                                                    : course.lms_outline === "read"
                                                      ? "From your course outline and LMS due dates."
                                                      : course.lms_outline === "failed"
                                                        ? "We couldn’t read your outline this time. Add when it meets, or sync again."
                                                        : "No outline in your LMS. Add when it meets."}
                                            </span>
                                        )}
                                    </div>
                                    {isEdit && (
                                        <button type="button" onClick={() => handleRemoveCourse(cIdx)} aria-label={`Remove ${course.course_id}`} className="w-11 h-11 rounded-full inline-flex items-center justify-center text-ink-60 hover:text-exam hover:bg-paper">
                                            <Icon name="trash" size={18} />
                                        </button>
                                    )}
                                </div>

                                {isEdit && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-paper rounded-2xl p-4">
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Room
                                            <input className={`${fieldCls} ${!course.classroom ? "!border-exam" : ""}`} value={course.classroom || ""} placeholder="e.g. SB212" onChange={(e) => handleUpdateCourse(cIdx, "classroom", e.target.value)} />
                                        </label>
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Days
                                            <input className={`${fieldCls} ${!course.rep_date ? "!border-exam" : ""}`} value={course.rep_date || ""} placeholder="Tuesday,Thursday" onChange={(e) => handleUpdateCourse(cIdx, "rep_date", e.target.value)} />
                                        </label>
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Starts at
                                            <input className={`${fieldCls} ${!course.start_time ? "!border-exam" : ""}`} value={course.start_time || ""} placeholder="13:30" onChange={(e) => handleUpdateCourse(cIdx, "start_time", e.target.value)} />
                                        </label>
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Ends at
                                            <input className={`${fieldCls} ${!course.end_time ? "!border-exam" : ""}`} value={course.end_time || ""} placeholder="15:30" onChange={(e) => handleUpdateCourse(cIdx, "end_time", e.target.value)} />
                                        </label>
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Term starts
                                            <input type="date" className={`${fieldCls} ${!course.start_date ? "!border-exam" : ""}`} value={course.start_date || ""} onChange={(e) => handleUpdateCourse(cIdx, "start_date", e.target.value)} />
                                        </label>
                                        <label className="flex flex-col gap-1 text-sm font-semibold">Term ends
                                            <input type="date" className={`${fieldCls} ${!course.end_date ? "!border-exam" : ""}`} value={course.end_date || ""} onChange={(e) => handleUpdateCourse(cIdx, "end_date", e.target.value)} />
                                        </label>
                                        <p className="m-0 sm:col-span-2 text-xs text-ink-60">
                                            Separate days with commas, e.g. Monday,Wednesday,Friday. Week dates and deadlines are built from the term start; set it, then use Refine with my dates for week-based deadlines.
                                        </p>
                                    </div>
                                )}

                                <div className="flex flex-col">
                                    {(course.exams || []).map((exam, eIdx) => (
                                        <ReviewRow
                                            key={`e${eIdx}`}
                                            id={`c${cIdx}-e${eIdx}`}
                                            checked={isIncluded(exam)}
                                            onToggle={(on) => toggleItem(cIdx, "exams", eIdx, on)}
                                            title={exam.exam_topic || "Untitled exam"}
                                            meta={itemMeta("exams", exam)}
                                            note={itemNote("exams", exam)}
                                            tag={itemTag("exams", exam)}
                                        >
                                            {(isEdit || (lmsImport && exam.lms_source)) && (
                                                <div className="flex flex-col gap-2">
                                                    {renderLmsMeta(exam)}
                                                    {isEdit && isIncluded(exam) && (
                                                        <>
                                                            <div className="flex gap-2 items-center">
                                                                <input aria-label="Exam title" className={`${fieldCls} flex-1 min-w-0`} value={exam.exam_topic} placeholder="Exam title" onChange={(e) => handleUpdateItem(cIdx, "exams", eIdx, "exam_topic", e.target.value)} />
                                                                <button type="button" onClick={() => handleRemoveItem(cIdx, "exams", eIdx)} aria-label="Delete exam" className="w-11 h-11 rounded-full inline-flex items-center justify-center text-ink-60 hover:text-exam"><Icon name="trash" size={16} /></button>
                                                            </div>
                                                            {renderDateEditor(cIdx, "exams", eIdx, exam)}
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </ReviewRow>
                                    ))}
                                    {(course.assignments || []).map((asg, aIdx) => (
                                        <ReviewRow
                                            key={`a${aIdx}`}
                                            id={`c${cIdx}-a${aIdx}`}
                                            checked={isIncluded(asg)}
                                            onToggle={(on) => toggleItem(cIdx, "assignments", aIdx, on)}
                                            title={asg.assignment_topic || "Untitled assignment"}
                                            meta={itemMeta("assignments", asg)}
                                            note={itemNote("assignments", asg) || (!isEdit && hasText(asg.assignment_detail) ? asg.assignment_detail : null)}
                                            tag={itemTag("assignments", asg)}
                                        >
                                            {(isEdit || (lmsImport && asg.lms_source)) && (
                                                <div className="flex flex-col gap-2">
                                                    {renderLmsMeta(asg)}
                                                    {isEdit && isIncluded(asg) && (
                                                        <>
                                                            <div className="flex gap-2 items-center">
                                                                <input aria-label="Assignment title" className={`${fieldCls} flex-1 min-w-0`} value={asg.assignment_topic} placeholder="Assignment title" onChange={(e) => handleUpdateItem(cIdx, "assignments", aIdx, "assignment_topic", e.target.value)} />
                                                                <button type="button" onClick={() => handleRemoveItem(cIdx, "assignments", aIdx)} aria-label="Delete assignment" className="w-11 h-11 rounded-full inline-flex items-center justify-center text-ink-60 hover:text-exam"><Icon name="trash" size={16} /></button>
                                                            </div>
                                                            <textarea aria-label="Details" className={`${fieldCls} py-2 w-full`} value={asg.assignment_detail || ""} placeholder="Details" onChange={(e) => handleUpdateItem(cIdx, "assignments", aIdx, "assignment_detail", e.target.value)} />
                                                            {isWeekly(asg) ? (
                                                                <div className="flex gap-2.5 items-center flex-wrap">
                                                                    <Tag tone="due">Weekly</Tag>
                                                                    {/* A select, not free text: finalize only expands full
                                                                        weekday names, so a typo like "Sun" would silently
                                                                        become a single deadline on day 1. */}
                                                                    <select aria-label="Due every" className={`${fieldCls} ${weekdayMissing(asg) ? "!border-exam" : ""}`} value={weekdayName(asg.recurrence_weekday)} onChange={(e) => handleUpdateItem(cIdx, "assignments", aIdx, "recurrence_weekday", e.target.value)}>
                                                                        <option value="">Pick a day</option>
                                                                        {days.map((d) => <option key={d} value={d}>{d}</option>)}
                                                                    </select>
                                                                    <button type="button" onClick={() => handleUpdateItem(cIdx, "assignments", aIdx, "recurrence", "")} className={linkBtn}>Make it a one-off</button>
                                                                </div>
                                                            ) : (
                                                                renderDateEditor(cIdx, "assignments", aIdx, asg,
                                                                    <button type="button" onClick={() => handleUpdateItem(cIdx, "assignments", aIdx, "recurrence", "weekly")} className={linkBtn}>Repeats weekly?</button>)
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </ReviewRow>
                                    ))}
                                    {(weeks.length > 0 || isEdit) && (
                                        <ReviewRow
                                            id={`c${cIdx}-weeks`}
                                            checked={!course.skip_weeks}
                                            onToggle={(on) => handleUpdateCourse(cIdx, "skip_weeks", !on)}
                                            title={`${weeks.length} weekly topic${weeks.length === 1 ? "" : "s"}`}
                                            meta={weekNums.length ? `Weeks ${Math.min(...weekNums)}–${Math.max(...weekNums)}` : null}
                                            tag={course.skip_weeks ? { tone: "neutral", text: "Not added" } : null}
                                        >
                                            {isEdit && !course.skip_weeks && (
                                                <div className="flex flex-col gap-2">
                                                    {weeks.map((week, wIdx) => (
                                                        <div key={wIdx} className="flex gap-2.5 items-center">
                                                            <span className="font-mono text-xs text-ink-60 w-10 shrink-0">W{week.week_number}</span>
                                                            <input aria-label={`Week ${week.week_number} topic`} className={`${fieldCls} flex-1 min-w-0`} value={week.week_topic} onChange={(e) => handleUpdateItem(cIdx, "weeks", wIdx, "week_topic", e.target.value)} />
                                                            <button type="button" onClick={() => handleRemoveItem(cIdx, "weeks", wIdx)} aria-label={`Delete week ${week.week_number}`} className="w-11 h-11 rounded-full inline-flex items-center justify-center text-ink-60 hover:text-exam"><Icon name="trash" size={16} /></button>
                                                        </div>
                                                    ))}
                                                    <button type="button" onClick={() => handleAddItem(cIdx, "weeks")} className={`${linkBtn} self-start min-h-[44px]`}>+ Add week</button>
                                                </div>
                                            )}
                                        </ReviewRow>
                                    )}
                                    {isEdit && (
                                        <div className="flex gap-5 pt-2">
                                            <button type="button" onClick={() => handleAddItem(cIdx, "exams")} className={`${linkBtn} min-h-[44px]`}>+ Add exam</button>
                                            <button type="button" onClick={() => handleAddItem(cIdx, "assignments")} className={`${linkBtn} min-h-[44px]`}>+ Add assignment</button>
                                        </div>
                                    )}
                                </div>
                            </section>
                        );
                    })}
                </div>

                {/* Footer: count + save. Sticks above the phone nav. */}
                <div className="sticky bottom-[96px] md:bottom-4 z-20 -mx-4 md:mx-0 px-4 md:px-5 py-3.5 bg-cream md:bg-white md:rounded-full md:shadow-float border-t border-cobalt-line md:border-0 flex items-center gap-2.5">
                    <span className="flex-1 text-sm text-ink">
                        <b>{ticked}</b> of {total} selected
                        {anyMissing && <span className="block text-xs text-exam-dark">Fill in the marked details to save.</span>}
                    </span>
                    <button type="button" onClick={() => { leaveLmsImport(); setViewState("initial"); }} className="min-h-[44px] px-4 rounded-full border border-cobalt-line bg-white text-ink text-[15px] font-semibold">
                        Back
                    </button>
                    <button type="button" onClick={handleFinalize} disabled={anyMissing} className="min-h-[44px] px-[18px] rounded-full bg-cobalt text-white text-[15px] font-semibold inline-flex items-center gap-1.5 hover:bg-cobalt-dark disabled:opacity-50 disabled:cursor-not-allowed">
                        <Icon name="check" size={18} stroke={2} /> Add to my week
                    </button>
                </div>
            </>,
        );
    }

    // ── Start: upload, or add by hand ────────────────────────────────────────
    const fieldErr = (f) => errors[f];
    return page(
        <>
            <h1 className="t-display m-0 text-[36px] md:text-[56px] leading-[1.05] text-center pt-2 md:pt-6">
                {status === "upload" ? <>Drop in a syllabus.<br />We’ll build your week.</> : <>Add a class by hand.</>}
            </h1>

            {lmsError && <FormAlert>{lmsError}</FormAlert>}

            {status === "upload" ? (
                <UploadCard onFile={analyzeFile} />
            ) : null}

            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 pb-1">
                {status === "upload" ? (
                    <ChipButton onClick={() => setStatus("manual")}>
                        <Icon name="edit" size={18} stroke={2} /> Add by hand
                    </ChipButton>
                ) : (
                    <ChipButton onClick={() => setStatus("upload")}>
                        <UploadIcon size={18} /> Upload a syllabus instead
                    </ChipButton>
                )}
                <ChipButton onClick={() => setShowHelp((v) => !v)} pressed={showHelp}>
                    <InfoIcon size={18} /> What we look for
                </ChipButton>
            </div>

            {showHelp && (
                <div className="bg-white rounded-3xl shadow-float p-5 flex flex-col gap-2 text-[15px] leading-relaxed">
                    <p className="m-0 font-semibold">From your syllabus we pull:</p>
                    <ul className="m-0 pl-5 list-disc text-ink-60">
                        <li>When and where each class and lab meets, and the term dates</li>
                        <li>Weekly topics</li>
                        <li>Exams and deadlines, with their dates</li>
                    </ul>
                    <p className="m-0 text-ink-60">
                        We never make up a date. If the syllabus doesn’t give one, you can use our guess, add it yourself or leave it TBA. You check everything before it’s saved.
                    </p>
                </div>
            )}

            {status === "manual" && (
                <form className="bg-white rounded-3xl shadow-float p-5 sm:p-7 flex flex-col gap-[18px]" onSubmit={handleSubmit}>
                    <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-[18px]">
                        <AuthField id="add-name" label="Course name" name="course_name" value={formData.course_name} onChange={handleChange} placeholder="Intro to Machine Learning" error={fieldErr("course_name")} required />
                        <AuthField id="add-code" label="Course code" name="course_id" value={formData.course_id} onChange={handleChange} placeholder="CS 188" error={fieldErr("course_id")} required />
                    </div>
                    <AuthField id="add-room" label="Room" name="classroom" value={formData.classroom} onChange={handleChange} placeholder="Bldg 200, Rm 005" error={fieldErr("classroom")} required />
                    <div className="grid grid-cols-2 gap-[18px]">
                        <AuthField id="add-start-time" label="Starts at" type="time" name="start_time" value={formData.start_time} onChange={handleChange} error={fieldErr("start_time")} required />
                        <AuthField id="add-end-time" label="Ends at" type="time" name="end_time" value={formData.end_time} onChange={handleChange} error={fieldErr("end_time")} required />
                    </div>
                    <div className="grid grid-cols-2 gap-[18px]">
                        <AuthField id="add-start-date" label="Term starts" type="date" name="start_date" value={formData.start_date} onChange={handleChange} error={fieldErr("start_date")} required />
                        <AuthField id="add-end-date" label="Term ends" type="date" name="end_date" value={formData.end_date} onChange={handleChange} error={fieldErr("end_date")} required />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <span className="text-sm font-semibold">Meets on</span>
                        <DayPicker selected={selectedDays} onToggle={handleDayToggle} />
                        {fieldErr("rep_date") && <p className="m-0 text-[13px] font-medium text-exam-dark">{[].concat(fieldErr("rep_date"))[0]}</p>}
                    </div>
                    <FormAlert>{errors.non_field_errors?.[0] ?? errors.detail}</FormAlert>
                    <button type="submit" className={`${primaryBtn} w-full min-h-[56px] text-[17px]`}>Add class</button>
                </form>
            )}
        </>,
    );
}
