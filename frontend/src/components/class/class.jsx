import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { authenticatedFetch } from "../../utils/api";
import { Icon } from "@/components/shared/brand";
import { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { Tag } from "@/components/week/week-ui";
import { courseColorMap, baseCode } from "@/utils/course-colors";
import ClassesList from "./ClassesList";
import ClassView from "./ClassView";


// Fields inside an item card (weeks/exams/deadlines) need min-w-0, or an
// empty flex-1 input collapses to its intrinsic width instead of filling.
const nestedField = (extra = "") => fieldClass(`min-w-0 ${extra}`);

// Icon-only delete for an item row.
const RemoveItemBtn = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 text-exam hover:bg-exam-light transition-colors"
  >
    <Icon name="trash" size={18} stroke={2} />
  </button>
);

const EditorSection = ({ title, onAdd, addLabel, children, empty }) => (
  <section className="bg-white rounded-3xl shadow-float p-5 md:p-6 flex flex-col gap-3">
    <div className="flex justify-between items-center gap-3">
      <h2 className="t-display m-0 text-2xl">{title}</h2>
      {onAdd && (
        <button type="button" onClick={onAdd} className="min-h-[44px] px-3 -mr-2 rounded-full text-[15px] font-semibold text-cobalt hover:bg-cobalt-light inline-flex items-center gap-1.5">
          <Icon name="plus" size={18} stroke={2.4} /> {addLabel}
        </button>
      )}
    </div>
    {children}
    {empty && <p className="m-0 text-[15px] text-ink-60">{empty}</p>}
  </section>
);

// Date for an exam/deadline. Blank = not announced yet (e.g. a final before
// the schedule is out); an estimate stays flagged until the student changes
// the date or confirms it.
const ItemDateField = ({ id, label, value, isEstimate, onChange, onConfirm }) => (
  <div>
    <FieldLabel htmlFor={id}>{label}</FieldLabel>
    <div className="flex items-center gap-2.5 flex-wrap">
      <input id={id} type="date" className={nestedField("sm:w-56")} value={value} onChange={(ev) => onChange(ev.target.value)} />
      {!value ? (
        <span className="text-[13px] text-ink-60">Leave blank if it isn't announced yet</span>
      ) : isEstimate ? (
        <>
          <Tag tone="guess">Estimate</Tag>
          <button type="button" onClick={onConfirm} className="min-h-[40px] text-[13px] font-semibold text-cobalt hover:text-ink">It's the real date</button>
        </>
      ) : null}
    </div>
  </div>
);

// Inline editor for a saved course: core fields + add/edit/delete of weeks,
// exams and deadlines. Module scope so it isn't re-created each render.
const CourseEditor = ({ draft, setDraft, onSave, onCancel, saving, error, onDelete, dropping }) => {
  const [confirmDrop, setConfirmDrop] = useState(false);
  const setField = (f, v) => setDraft((d) => ({ ...d, [f]: v }));
  const setItem = (kind, i, f, v) => setDraft((d) => {
    const arr = [...d[kind]];
    arr[i] = { ...arr[i], [f]: v };
    return { ...d, [kind]: arr };
  });
  // Typing a date makes it the real one — an estimate stops being one.
  const setDate = (kind, i, f, v) => setDraft((d) => {
    const arr = [...d[kind]];
    arr[i] = { ...arr[i], [f]: v, date_is_estimate: false };
    return { ...d, [kind]: arr };
  });
  const removeItem = (kind, i) => setDraft((d) => ({ ...d, [kind]: d[kind].filter((_, idx) => idx !== i) }));
  const addItem = (kind) => setDraft((d) => {
    const blank = kind === "weeks"
      ? { week_number: d.weeks.reduce((m, w) => Math.max(m, Number(w.week_number) || 0), 0) + 1, week_topic: "", week_date: d.start_date || "" }
      : kind === "exams"
        ? { exam_topic: "", exam_date: "", exam_details: "" }
        : { assignment_topic: "", assignment_due: "", assignment_detail: "" };
    return { ...d, [kind]: [...d[kind], blank] };
  });

  const itemCard = "bg-paper rounded-2xl p-4 flex flex-col gap-3";

  return (
    <div className="flex flex-col gap-4">
      <EditorSection title="Class info">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="ce-name">Name</FieldLabel>
            <input id="ce-name" className={fieldClass()} value={draft.course_name} onChange={(e) => setField("course_name", e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="ce-room">Room</FieldLabel>
            <input id="ce-room" className={fieldClass()} value={draft.classroom} onChange={(e) => setField("classroom", e.target.value)} placeholder="SB 212" />
          </div>
          <div>
            <FieldLabel htmlFor="ce-days">Days</FieldLabel>
            <input id="ce-days" className={fieldClass()} value={draft.rep_date} onChange={(e) => setField("rep_date", e.target.value)} placeholder="Monday,Wednesday" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="ce-start">Starts</FieldLabel>
              <input id="ce-start" type="time" className={fieldClass("font-mono")} value={(draft.start_time || "").slice(0, 5)} onChange={(e) => setField("start_time", e.target.value)} />
            </div>
            <div>
              <FieldLabel htmlFor="ce-end">Ends</FieldLabel>
              <input id="ce-end" type="time" className={fieldClass("font-mono")} value={(draft.end_time || "").slice(0, 5)} onChange={(e) => setField("end_time", e.target.value)} />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="ce-from">First day of term</FieldLabel>
            <input id="ce-from" type="date" className={fieldClass()} value={draft.start_date} onChange={(e) => setField("start_date", e.target.value)} />
          </div>
          <div>
            <FieldLabel htmlFor="ce-to">Last day of term</FieldLabel>
            <input id="ce-to" type="date" className={fieldClass()} value={draft.end_date} onChange={(e) => setField("end_date", e.target.value)} />
          </div>
        </div>
      </EditorSection>

      <EditorSection title="Weekly topics" onAdd={() => addItem("weeks")} addLabel="Add week" empty={draft.weeks.length === 0 && "No weeks yet."}>
        {draft.weeks.map((w, i) => (
          <div key={i} className={itemCard}>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[13px] text-ink-60 shrink-0 w-10">W{w.week_number}</span>
              <input aria-label={`Week ${w.week_number} topic`} className={nestedField("flex-1")} placeholder="Topic" value={w.week_topic} onChange={(e) => setItem("weeks", i, "week_topic", e.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("weeks", i)} label={`Remove week ${w.week_number}`} />
            </div>
            <div>
              <FieldLabel htmlFor={`ce-w${i}`}>Week starts</FieldLabel>
              <input id={`ce-w${i}`} type="date" className={nestedField("sm:w-56")} value={w.week_date} onChange={(e) => setItem("weeks", i, "week_date", e.target.value)} />
            </div>
          </div>
        ))}
      </EditorSection>

      <EditorSection title="Exams" onAdd={() => addItem("exams")} addLabel="Add exam" empty={draft.exams.length === 0 && "No exams yet."}>
        {draft.exams.map((e, i) => (
          <div key={i} className={itemCard}>
            <div className="flex items-center gap-2">
              <input aria-label="Exam name" className={nestedField("flex-1")} placeholder="Midterm" value={e.exam_topic} onChange={(ev) => setItem("exams", i, "exam_topic", ev.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("exams", i)} label={`Remove ${e.exam_topic || "exam"}`} />
            </div>
            <ItemDateField id={`ce-x${i}`} label="Date" value={e.exam_date} isEstimate={e.date_is_estimate}
              onChange={(v) => setDate("exams", i, "exam_date", v)}
              onConfirm={() => setItem("exams", i, "date_is_estimate", false)} />
            <input aria-label="Exam details" className={nestedField()} placeholder="Details (optional)" value={e.exam_details || ""} onChange={(ev) => setItem("exams", i, "exam_details", ev.target.value)} />
          </div>
        ))}
      </EditorSection>

      <EditorSection title="Deadlines" onAdd={() => addItem("assignments")} addLabel="Add deadline" empty={draft.assignments.length === 0 && "No deadlines yet."}>
        {draft.assignments.map((a, i) => (
          <div key={i} className={itemCard}>
            <div className="flex items-center gap-2">
              <input aria-label="Assignment name" className={nestedField("flex-1")} placeholder="Assignment 1" value={a.assignment_topic} onChange={(ev) => setItem("assignments", i, "assignment_topic", ev.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("assignments", i)} label={`Remove ${a.assignment_topic || "deadline"}`} />
            </div>
            <ItemDateField id={`ce-a${i}`} label="Due" value={a.assignment_due} isEstimate={a.date_is_estimate}
              onChange={(v) => setDate("assignments", i, "assignment_due", v)}
              onConfirm={() => setItem("assignments", i, "date_is_estimate", false)} />
            <input aria-label="Assignment details" className={nestedField()} placeholder="Details (optional)" value={a.assignment_detail || ""} onChange={(ev) => setItem("assignments", i, "assignment_detail", ev.target.value)} />
          </div>
        ))}
      </EditorSection>

      {error && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}
      <div className="flex gap-2.5">
        <button type="button" onClick={onCancel} className={btnClass("outline")}>Cancel</button>
        <button type="button" onClick={onSave} disabled={saving} className={btnClass("primary", "flex-1")}>
          {saving ? "Saving…" : "Save changes"}
        </button>
      </div>

      {/* Drop the whole course */}
      <section className="mt-4 rounded-3xl border-[1.5px] border-exam/30 p-5 flex flex-col gap-3">
        <h2 className="m-0 text-[17px] font-semibold">Drop this class</h2>
        <p className="m-0 text-[15px] text-ink-60">Removes the class and all its weeks, exams and deadlines for good.</p>
        {!confirmDrop ? (
          <button type="button" onClick={() => setConfirmDrop(true)} className={btnClass("danger-outline", "self-start")}>
            <Icon name="trash" size={18} stroke={2} /> Drop class
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={onDelete} disabled={dropping} className={btnClass("danger")}>
              {dropping ? "Dropping…" : "Yes, drop it"}
            </button>
            <button type="button" onClick={() => setConfirmDrop(false)} className={btnClass("quiet")}>Keep it</button>
          </div>
        )}
      </section>
    </div>
  );
};

/**
 * /class (all classes) and /class/:courseName (one class). Owns loading my
 * courses and the course editor; the views are ClassesList and ClassView.
 */
export const ClassDetails = ({ currentUser, respondToFriendRequest, respondToEventInvite }) => {
  const { courseName } = useParams();
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  // The parent course for this page; a lab/tutorial section shares its code.
  const fetchedCourse = courseName
    ? courses.find((c) => c.course_id === courseName && !c.parent_course) || courses.find((c) => c.course_id === courseName) || null
    : null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const colors = courseColorMap(courses);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const startEdit = () => {
    const c = fetchedCourse;
    if (!c) return;
    setDraft({
      id: c.id,
      course_name: c.course_name || "",
      classroom: c.classroom || "",
      start_time: c.start_time || "",
      end_time: c.end_time || "",
      rep_date: c.rep_date || "",
      start_date: c.start_date || "",
      end_date: c.end_date || "",
      weeks: (c.weeks || []).map((w) => ({ id: w.id, week_number: w.week_number, week_topic: w.week_topic || "", week_date: (w.week_date || "").slice(0, 10) })),
      exams: (c.exams || []).map((e) => ({ id: e.id, exam_topic: e.exam_topic || "", exam_date: (e.exam_date || "").slice(0, 10), date_is_estimate: !!e.date_is_estimate, exam_details: e.exam_details || "" })),
      assignments: (c.assignments || []).map((a) => ({ id: a.id, assignment_topic: a.assignment_topic || "", assignment_due: (a.assignment_due || "").slice(0, 10), date_is_estimate: !!a.date_is_estimate, assignment_detail: a.assignment_detail || "" })),
    });
    setSaveError(null);
    setEditing(true);
  };

  const cancelEdit = () => { setEditing(false); setDraft(null); setSaveError(null); };

  // RouteSeo gives every /class/* page the list's title; name the tab after
  // the course once it has loaded. Runs after RouteSeo's own effect (it sits
  // before the routes in App), including on /class/A → /class/B.
  const pageTitle = fetchedCourse ? [fetchedCourse.course_id, fetchedCourse.course_name].filter(Boolean).join(" · ") : "";
  useEffect(() => {
    if (pageTitle) document.title = `${pageTitle} — Timetify`;
  }, [pageTitle, courseName]);

  // <main> is the scroll container; entering or leaving the editor swaps the
  // whole page, so start it from the top rather than mid-form.
  useEffect(() => {
    document.querySelector("main")?.scrollTo({ top: 0 });
  }, [editing]);

  const [dropping, setDropping] = useState(false);
  const dropCourse = async () => {
    if (!draft?.id) return;
    setDropping(true);
    setSaveError(null);
    const base = import.meta.env.VITE_API_URL;
    try {
      // DELETE cascades to child courses, weeks, exams and assignments server-side.
      await req(`${base}/api/courses/${draft.id}/`, "DELETE");
      window.location.href = "/class";
    } catch (err) {
      console.error("Failed to drop course", err);
      setSaveError("Couldn't drop this class. Try again.");
      setDropping(false);
    }
  };

  const req = async (url, method, body) => {
    const res = await authenticatedFetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`${method} ${url} -> ${res.status}`);
    return res;
  };

  const saveEdit = async () => {
    const d = draft;
    const bad =
      d.weeks.some((w) => !w.week_topic.trim() || !w.week_date) ||
      d.exams.some((e) => !e.exam_topic.trim()) ||
      d.assignments.some((a) => !a.assignment_topic.trim());
    if (bad) { setSaveError("Every week needs a topic and a date, and every exam and deadline needs a name."); return; }
    setSaving(true);
    setSaveError(null);
    const base = import.meta.env.VITE_API_URL;
    // A blank exam/assignment date is saved as TBA (null), not rejected.
    const toDT = (s) => (s ? `${s}T00:00:00Z` : null);
    try {
      await req(`${base}/api/courses/${d.id}/`, "PATCH", {
        course_name: d.course_name,
        classroom: d.classroom,
        start_time: d.start_time,
        end_time: d.end_time,
        rep_date: d.rep_date,
        start_date: d.start_date || null,
        end_date: d.end_date || null,
      });
      const sync = async (kind, orig, arr, payload) => {
        const keptIds = new Set(arr.filter((x) => x.id).map((x) => x.id));
        for (const o of (orig || [])) {
          if (!keptIds.has(o.id)) await req(`${base}/api/${kind}/${o.id}/`, "DELETE");
        }
        for (const it of arr) {
          const p = payload(it);
          if (it.id) await req(`${base}/api/${kind}/${it.id}/`, "PATCH", p);
          else await req(`${base}/api/${kind}/`, "POST", p);
        }
      };
      await sync("weeks", fetchedCourse.weeks, d.weeks, (w) => ({ course: d.id, week_number: Number(w.week_number) || 1, week_topic: w.week_topic, week_date: w.week_date }));
      await sync("exams", fetchedCourse.exams, d.exams, (e) => ({ course: d.id, exam_topic: e.exam_topic, exam_date: toDT(e.exam_date), date_is_estimate: !!(e.exam_date && e.date_is_estimate), exam_details: e.exam_details || "" }));
      await sync("assignments", fetchedCourse.assignments, d.assignments, (a) => ({ course: d.id, assignment_topic: a.assignment_topic, assignment_due: toDT(a.assignment_due), date_is_estimate: !!(a.assignment_due && a.date_is_estimate), assignment_detail: a.assignment_detail || "" }));
      window.location.reload();
    } catch (err) {
      console.error("Failed to save course edits", err);
      setSaveError("Couldn't save your changes. Try again.");
      setSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/courses/`);
        if (res.ok && !cancelled) {
          const data = await res.json();
          setCourses(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Failed to fetch courses", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // "/class/:code?edit=1" (the home page's exam-date nudge) opens the editor
  // once the course has loaded, then drops the param so a reload doesn't.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get("edit") !== "1" || !fetchedCourse || editing) return;
    startEdit();
    setSearchParams({}, { replace: true });
  }, [searchParams, fetchedCourse]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!courseName) {
    return (
      <ClassesList
        courses={courses}
        loading={loading}
        currentUser={currentUser}
        respondToFriendRequest={respondToFriendRequest}
        respondToEventInvite={respondToEventInvite}
        today={today}
      />
    );
  }

  if (editing && draft) {
    return (
      <div className="max-w-[860px] mx-auto w-full box-border px-4 md:px-8 pt-3.5 md:pt-2 pb-28 md:pb-14 flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">Edit course</span>
          <h1 className="t-display m-0 text-[36px] md:text-[48px] leading-none">{fetchedCourse?.course_name || courseName}</h1>
        </div>
        <CourseEditor draft={draft} setDraft={setDraft} onSave={saveEdit} onCancel={cancelEdit} saving={saving} error={saveError} onDelete={dropCourse} dropping={dropping} />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto w-full box-border px-5 md:px-8 pt-6 flex flex-col gap-4" aria-busy="true">
        <div className="w-[220px] h-[210px] rounded-[18px] bg-ink-8 animate-pulse" />
        <div className="h-10 w-2/3 rounded-full bg-ink-8 animate-pulse" />
        <div className="h-4 w-1/2 rounded-full bg-ink-8 animate-pulse" />
      </div>
    );
  }

  if (!fetchedCourse) {
    return (
      <div className="max-w-[640px] mx-auto w-full box-border px-5 md:px-8 pt-6 pb-28">
        <div className="bg-white rounded-3xl shadow-float p-8 flex flex-col items-center text-center gap-3">
          <h1 className="t-display m-0 text-[28px]">{courseName} isn’t on your timetable yet</h1>
          <p className="m-0 text-base text-ink-60 max-w-sm">
            Add it and we’ll read your syllabus into weeks, exams and deadlines.
          </p>
          <button
            type="button"
            onClick={() => navigate("/Add")}
            className="mt-2 min-h-[48px] px-5 rounded-full bg-cobalt text-white text-[15px] font-semibold hover:bg-cobalt-dark"
          >
            Add {courseName}
          </button>
        </div>
      </div>
    );
  }

  return (
    <ClassView
      course={fetchedCourse}
      courses={courses}
      color={colors[baseCode(fetchedCourse)]}
      today={today}
      onEdit={startEdit}
    />
  );
};
