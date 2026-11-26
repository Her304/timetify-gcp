# AI course parse (`backend/main/pdf.py`)

- Provider is configured by `COURSE_PARSER_PROVIDER`: production uses Spur `spur-glm-5-3` (table-aware text extraction); set it to `openai` to use `gpt-5-mini` and native OpenAI PDF Files. `.docx` uses python-docx, walked in document order so **tables are included** (`Document.paragraphs` alone skips them, and Word syllabi keep schedules + due dates in tables).
- **Spur reasoning must be `"low"`, not `"none"`.** Spur's GLM doesn't recognise `"none"` (or `thinking: disabled` / `enable_thinking: false`) and reasons at full effort; on a real outline that spent the whole `max_tokens` budget and returned empty content, so every upload failed. `max_tokens` (12000) covers reasoning + answer. Empty content now raises a clear error and logs `spur.empty_completion`.
- Model choice (2026-11-16 bake-off, 6 synthetic outlines × 2–3 runs, prod request settings): `spur-glm-5-3` and `spur-deepseek-v4` both 106/108 checks; `spur-glm-5-2` 98/108 + one invalid answer, and no longer in Spur's model list. Both new models sometimes collapse multiple lab sections into none; GLM-5.3 once put a computed "week 7" date into the real `exam_date` field (DeepSeek's miss left a date null). Chose GLM-5.3 (cheaper, ~$0.002/outline).
- Schema returns `None` for unstated fields — never fabricate. Dates are `datetime.date`.
- **Reparse cap** = 3 / 24 h / user. Set `is_reparse=true` on `/api/courses/analyze/`; first free. Response carries `reparse_remaining`.
- **Add page** (`components/add/add.jsx`): overlap finalize returns `{error:"overlap", a, b, day}` → dedicated conflict screen.

## Refine with dates

- `start_date`/`end_date` are **editable + required** on the review page (step 3) — a course won't save without them (`Course.{start,end}_date` are non-null `DateField`s; `convert_date(None)` → `None` → save fails).
- **Exam/assignment dates are NOT required** — see "Undated items" below. Only a weekly assignment's weekday is (`weekdayMissing` → `anyMissing`), picked from a `<select>` because `_weekly_occurrences` only accepts full weekday names.
- Week-relative deadlines ("week 3", "end of week 5") come back `null` on first parse — the model can't date them without knowing when week 1 is.
- **"refine with my dates"** button re-runs analyze with `is_reparse=true` + a `context` JSON field (`{start_date, end_date}`, normalized server-side via `convert_date`). `process_course_outline(user_context=…)` appends `_refine_section` to the prompt so the model resolves those deadlines. Counts against the reparse cap.
- Refine **merges** into current edits (not replace): `mergeRefinedCourses`/`mergeList`/`fillBlanks` in `add.jsx` keep manual edits, fill only blank fields (match courses by `course_id`/name, exams/assignments by topic, weeks by number), and append new items.

## Undated items (TBA / estimate)

- Three states per exam/assignment: **confirmed** (date set), **estimate** (date set + `date_is_estimate`), **TBA** (`exam_date`/`assignment_due` null). Null, never a stand-in date: finalize used to put a date-less item on `course_start_date`, so a TBA final showed on day 1 of term.
- Parse: `suggested_date` + `suggestion_basis` on `ExtractedExam`/`ExtractedAssignment` (prompt §2b) — only when the real date is null and the outline gives a basis (tied to a dated lab, a registrar window, classes ending). Kept out of the real date field so a guess can't pass as stated.
- Review page (`add.jsx`, `dateState`): edit view asks "The syllabus doesn't give a date for this. Do you have it?" → "Yes, I have it" = date input; otherwise our guess (if any) → "Use this date" saves an estimate, "No, leave it TBA" = TBA. Unanswered = TBA on save; nothing blocks saving. `date_mode` is review-only state; finalize reads the date + `date_is_estimate` (`_is_estimate`: real JSON `true` and a date). Bulk actions accept every suggested date or leave them all TBA. Refine replaces an accepted estimate with a real date it finds (`preferRealDate`), never a typed one.
- Estimates show in the app as "estimated date"/"est."; TBA shows a dashed "TBD" stub with "Add date" (opens the editor) on the class page, listed after dated items. Stored dates are midnight UTC meaning date-only — read them with `utils/item-dates.js` `wallClock`, never `new Date(…)` (that shifts them a day back in the Americas). The class editor treats a blank date as TBA and has "it's the real date" to clear the estimate flag; typing a date clears it too.
- **Export skips TBA + estimated** (`calendar_export._exportable`) — the file never updates, so a guess would outlive the real date. The export box says how many were left out.
- **Exam-date nudge** (`components/week/ExamDateNudge.jsx`): a TBA or future-estimated exam shows on the Week screen (side column / under the Day agenda) from 28 days before its course's `end_date` to 21 days after, linking to `/class/<code>?edit=1` (auto-opens the editor). "Remind me later" hides it until 14 days out; a second snooze stops it. Snoozes are per-browser (`localStorage`).

## Recurring assignments

- `ExtractedAssignment` has `recurrence` (`"weekly"`/null) + `recurrence_weekday` (full weekday). Prompt §4b: weekly-repeating assignments (e.g. "homework due each Sunday") set these and leave `assignment_due` null.
- Finalize expands them into one `Assignment` per week across the term via `_weekly_occurrences(start, end, weekday)` (capped 40). Non-recurring stay single (null due → TBA). Review UI shows a Weekly tag (or "Weekly · pick a day") with "Make it a one-off" / "Repeats weekly?" controls.

## Classes pages (`components/class/`)

- `class.jsx` `ClassDetails` loads `/api/courses/` once and owns the editor; `/class` renders `ClassesList` (course cards with a `CourseTile` composition per course colour, a due/exam tag for the next item within 7 days, search over code/name/room/topics/items, and "Coming up" across courses), `/class/:code` renders `ClassView` (tile, stats, Study session → `/add-event`, Export → `CourseCalendarExportModal`, Coming up, Topics windowed to 3 weeks before the current one). Helpers in `course-summary.js`. Panels show whenever data exists — no `has_ai_content` gate any more.
- The page resolves the **parent** course by `course_id` (sections share the code); section meetings join the schedule line ("Fri lab 13:00") and their exams/assignments join Coming up.

## Editing a saved course (`components/class/class.jsx`, `/class/:courseName`)

- Edit button (pencil, beside Export) → `CourseEditor`: core fields (name/classroom/days/time/start/end) + add/edit/delete weeks, exams, assignments.
- Save: `PATCH /api/courses/<pk>/` for scalars, then diff each list → `DELETE`/`PATCH`/`POST` per item. Exam/assignment dates sent as `…T00:00:00Z` (DateTimeField). Week/Exam/Assignment detail views are `RetrieveUpdateDestroy` (delete added).
- Save `window.location.reload()`s to resync the schedule tiles (fed by a separate `totalClasses` prop). **Parent course only** — child sections (e.g. `MA103-TH`) not edited here.
- **Drop the whole course**: editor footer has a "drop this class" action with an inline two-step confirm → `dropCourse` sends `DELETE /api/courses/<pk>/` then `window.location.href = "/class"`. `CourseDetailView.get_object` resolves child→parent, and `Course.parent_course` is `on_delete=CASCADE`, so one DELETE removes the parent, its child sections, and all their weeks/exams/assignments + `CourseSkip`s. Scoped to `user=request.user` — never touches other users' copies.
- **Not-recorded empty state**: opening `/class/:courseName` for a course the user hasn't added (no course with that code) shows a "{course} isn’t on your timetable yet" card with an "Add {course}" button → `navigate("/Add")`, instead of a blank card. Only after loading resolves.

## Add-page layout (`add.jsx` + presentational `add-ui.jsx`)

- Start screen: "Drop in a syllabus." headline, `UploadCard` (click or drop; **picking a file starts the analyze immediately** — no separate upload button), chips "Add by hand" (manual form) and "What we look for". Upload is the default mode. No step indicator.
- Review = the design's checklist: per course a colour swatch (`previewCourseColors` — the colour it will get: existing one on re-sync, else the next unused), schedule line, then one `ReviewRow` per exam/assignment plus one for the weekly-topics group, with Exam / Guess / TBA / No date / Weekly / Not added tags. **Unticked = not saved**: uploads set `skip` (and `skip_weeks` on the course), stripped by `withoutSkipped` before finalize; LMS imports reuse `lms_skip`, which apply already honours. The pencil toggles edit mode, which shows every existing editor (course fields, the date question, weekly weekday select, add/remove). Sticky footer: "N of M selected", Back, "Add to my week".
- Missing required fields still block "Add to my week"; undated items don't.

## Calendar export (`components/add/CalendarExport.jsx`, `main/calendar_export.py`)

- One-time `.ics` snapshot on the success screen after an **upload** (not manual add), covering only what that finalize created — finalize returns `course_pks` (main + child sections). Later edits don't sync; a live subscription feed was ruled out because it needs a permanent secret URL exposing class times + rooms.
- `POST /api/courses/calendar-link/` `{course_pks, tz}` (JWT; 404 unless every pk is the caller's) → `{url: "/api/courses/calendar/<token>.ics"}`, a `django.core.signing` token `{u, c, tz}` (salt `calendar-export`, 10 min). The frontend `window.location.assign`s it rather than fetch+blob: iOS only offers "Add to Calendar" for a real response, and a navigation can't carry the JWT — so the token is the credential (plain Django view; text errors, 404 bad / 410 expired).
- **Google** can't import from a link without OAuth: the button opens `calendar.google.com/calendar/r/settings/import` in a new tab (synchronously, before any `await`, or popup blockers eat it) and downloads the file. Touch devices get a "use a computer" note instead — Google's app can't import files.
- Builder is pure (like `availability.py`, `icalendar` lib). Class = one weekly `RRULE` from the first real meeting ≥ `start_date`, `UNTIL` end of `end_date` (UTC when zoned); `CourseSkip` → `EXDATE`; classroom `TBD` dropped; description links `/class/<parent code>`. Exams/assignments = all-day, `TRANSPARENT`, on the stored **UTC** date (localizing would shift them a day earlier in the Americas). UIDs `course|exam|assignment-<pk>@CANONICAL_DOMAIN` so re-imports update. No `VALARM`s.
- Timezone: browser `Intl…timeZone` → `resolve_tz` (regex + `ZoneInfo`) → `TZID` + a `VTIMEZONE` limited to term ±1 year (the `add_missing_timezones` default, 1970–2038, is ~70 lines). Missing/bogus zone → floating local times.
