import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { authenticatedFetch } from "../../utils/api";
import { T, FF, MonoLabel, Icon, PillBtn } from "@/components/shared/brand";
import { courseColorMap, baseCode } from "@/utils/course-colors";
import ClassesList from "./ClassesList";
import ClassView from "./ClassView";


const editInputCls = "w-full px-3 py-2 text-sm rounded-xl border border-ink-15 bg-cream focus:outline-none focus:border-coral";
// Fields nested inside a cream item card (weeks/exams/assignments) get a white
// fill instead — cream-on-cream made the boundary between card and field
// unreadable, and an empty flex-1 input with no min-w-0 was collapsing down to
// its intrinsic min-content size (a tiny nub) instead of filling the row.
const nestedInputCls = "w-full min-w-0 px-3 py-2 text-sm rounded-xl border border-ink-15 bg-white focus:outline-none focus:border-coral";
const fieldLabelCls = "text-[10px] text-ink-40 uppercase tracking-widest";

// Icon-only delete button for an item row — round touch target with a hover fill,
// sized to match the ~36px row height of a nestedInputCls field.
const RemoveItemBtn = ({ onClick, label }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:bg-white transition-colors"
  >
    <Icon name="trash" size={14} color={T.coralDk} />
  </button>
);

const EditorSectionHead = ({ label, onAdd }) => (
  <div className="flex justify-between items-center border-b border-ink-8 pb-2">
    <MonoLabel>{label}</MonoLabel>
    <button type="button" onClick={onAdd} className="text-xs font-semibold text-coral hover:text-coral-dark lowercase flex items-center gap-1">
      <Icon name="plus" size={12} stroke={2.6} />
      add
    </button>
  </div>
);

// Editor date field for an exam/assignment. Blank = date TBA (e.g. a final
// before the schedule is posted); an estimate stays flagged until the student
// changes the date or confirms it.
const ItemDateField = ({ label, value, isEstimate, onChange, onConfirm }) => (
  <div className="space-y-1">
    <span className={fieldLabelCls} style={{ fontFamily: FF.mono }}>{label}</span>
    <div className="flex items-center gap-2 flex-wrap">
      <input type="date" aria-label={label} className={`${nestedInputCls} sm:w-52`} value={value} onChange={(ev) => onChange(ev.target.value)} />
      {!value ? (
        <span className="text-[11px] text-ink-60 lowercase" style={{ fontFamily: FF.mono }}>blank = date tba</span>
      ) : isEstimate ? (
        <>
          <span className="text-[10px] font-semibold lowercase rounded-full px-2 py-0.5" style={{ fontFamily: FF.mono, background: T.lilac, color: T.ink }}>estimate</span>
          <button type="button" onClick={onConfirm} className="text-[11px] text-ink-60 hover:text-ink underline lowercase">it&apos;s the real date</button>
        </>
      ) : null}
    </div>
  </div>
);

// Inline editor for a saved course: core fields + add/edit/delete of weeks,
// exams and assignments. Kept at module scope so it isn't re-created each render.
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

  return (
    <div className="bg-white border border-ink-8 rounded-2xl p-5 space-y-6 shadow-sm">
      {/* core info */}
      <div className="space-y-3">
        <MonoLabel>class info</MonoLabel>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">name</span>
            <input className={editInputCls} value={draft.course_name} onChange={(e) => setField("course_name", e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">classroom</span>
            <input className={editInputCls} value={draft.classroom} onChange={(e) => setField("classroom", e.target.value)} placeholder="e.g. SB212" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">days</span>
            <input className={editInputCls} value={draft.rep_date} onChange={(e) => setField("rep_date", e.target.value)} placeholder="Monday,Wednesday" />
          </label>
          <div className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">time</span>
            <div className="flex items-center gap-2">
              <input className={editInputCls} value={draft.start_time} onChange={(e) => setField("start_time", e.target.value)} placeholder="13:30" />
              <span className="text-ink-40">→</span>
              <input className={editInputCls} value={draft.end_time} onChange={(e) => setField("end_time", e.target.value)} placeholder="15:30" />
            </div>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">starts</span>
            <input type="date" className={editInputCls} value={draft.start_date} onChange={(e) => setField("start_date", e.target.value)} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-ink-60 lowercase">ends</span>
            <input type="date" className={editInputCls} value={draft.end_date} onChange={(e) => setField("end_date", e.target.value)} />
          </label>
        </div>
      </div>

      {/* weeks */}
      <div className="space-y-3">
        <EditorSectionHead label="weeks" onAdd={() => addItem("weeks")} />
        {draft.weeks.map((w, i) => (
          <div key={i} className="bg-cream rounded-xl border border-ink-8 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <span
                className="text-xs text-ink-60 shrink-0 px-2.5 py-2 rounded-lg bg-white border border-ink-8"
                style={{ fontFamily: FF.mono }}
              >
                wk {w.week_number}
              </span>
              <input className={`${nestedInputCls} flex-1`} placeholder="topic" value={w.week_topic} onChange={(e) => setItem("weeks", i, "week_topic", e.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("weeks", i)} label={`remove week ${w.week_number}`} />
            </div>
            <label className="block space-y-1">
              <span className={fieldLabelCls} style={{ fontFamily: FF.mono }}>starts</span>
              <input type="date" className={`${nestedInputCls} sm:w-52`} value={w.week_date} onChange={(e) => setItem("weeks", i, "week_date", e.target.value)} />
            </label>
          </div>
        ))}
        {draft.weeks.length === 0 && <p className="text-xs text-ink-40">no weeks.</p>}
      </div>

      {/* exams */}
      <div className="space-y-3">
        <EditorSectionHead label="exams" onAdd={() => addItem("exams")} />
        {draft.exams.map((e, i) => (
          <div key={i} className="bg-cream rounded-xl border border-ink-8 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input className={`${nestedInputCls} flex-1`} placeholder="exam title" value={e.exam_topic} onChange={(ev) => setItem("exams", i, "exam_topic", ev.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("exams", i)} label="remove exam" />
            </div>
            <ItemDateField label="date" value={e.exam_date} isEstimate={e.date_is_estimate}
              onChange={(v) => setDate("exams", i, "exam_date", v)}
              onConfirm={() => setItem("exams", i, "date_is_estimate", false)} />
            <input className={nestedInputCls} placeholder="details (optional)" value={e.exam_details || ""} onChange={(ev) => setItem("exams", i, "exam_details", ev.target.value)} />
          </div>
        ))}
        {draft.exams.length === 0 && <p className="text-xs text-ink-40">no exams.</p>}
      </div>

      {/* assignments */}
      <div className="space-y-3">
        <EditorSectionHead label="assignments" onAdd={() => addItem("assignments")} />
        {draft.assignments.map((a, i) => (
          <div key={i} className="bg-cream rounded-xl border border-ink-8 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <input className={`${nestedInputCls} flex-1`} placeholder="assignment title" value={a.assignment_topic} onChange={(ev) => setItem("assignments", i, "assignment_topic", ev.target.value)} />
              <RemoveItemBtn onClick={() => removeItem("assignments", i)} label="remove assignment" />
            </div>
            <ItemDateField label="due" value={a.assignment_due} isEstimate={a.date_is_estimate}
              onChange={(v) => setDate("assignments", i, "assignment_due", v)}
              onConfirm={() => setItem("assignments", i, "date_is_estimate", false)} />
            <input className={nestedInputCls} placeholder="details (optional)" value={a.assignment_detail || ""} onChange={(ev) => setItem("assignments", i, "assignment_detail", ev.target.value)} />
          </div>
        ))}
        {draft.assignments.length === 0 && <p className="text-xs text-ink-40">no assignments.</p>}
      </div>

      {/* footer */}
      <div className="flex flex-col gap-2 pt-4 border-t border-ink-8">
        {error && <p className="text-xs text-coral-dark lowercase" style={{ fontFamily: FF.mono }}>{error}</p>}
        <div className="flex gap-3">
          <PillBtn onClick={onCancel} bg="#fff" fg={T.ink60} size="lg" style={{ flex: 1, border: `1px solid ${T.ink15}` }}>
            cancel
          </PillBtn>
          <PillBtn onClick={onSave} disabled={saving} bg={T.ink} fg={T.cream} size="lg" style={{ flex: 2 }}>
            {saving ? "saving…" : "save all →"}
          </PillBtn>
        </div>
      </div>

      {/* danger zone: drop the whole course */}
      <div className="flex flex-col gap-2 pt-4 border-t border-ink-8">
        <MonoLabel color={T.coralDk} fs={10}>danger zone</MonoLabel>
        {!confirmDrop ? (
          <button
            type="button"
            onClick={() => setConfirmDrop(true)}
            className="flex items-center gap-1.5 text-xs font-semibold text-coral-dark hover:text-coral lowercase"
          >
            <Icon name="trash" size={13} />
            drop this class
          </button>
        ) : (
          <div className="flex flex-col items-center gap-2 bg-cream rounded-xl p-3 border border-ink-8">
            <p className="text-xs text-ink-60 lowercase text-center">this permanently removes the class and all its weeks, exams &amp; assignments.</p>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setConfirmDrop(false)} className="text-xs font-semibold text-ink-40 hover:text-ink-60 lowercase">
                keep it
              </button>
              <PillBtn onClick={onDelete} disabled={dropping} bg={T.coral} fg="#fff" size="sm">
                {dropping ? "dropping…" : "yes, drop it"}
              </PillBtn>
            </div>
          </div>
        )}
      </div>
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
      setSaveError("couldn't drop this class. please try again.");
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
    if (bad) { setSaveError("every week needs a title and a date; every exam and assignment needs a title."); return; }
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
      setSaveError("couldn't save changes. please try again.");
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
