import { useState } from "react";
import { Icon } from "@/components/shared/brand";
import Sheet, { FieldLabel } from "@/components/shared/Sheet";
import { btnClass, fieldClass } from "@/components/shared/ui";
import { authenticatedFetch } from "@/utils/api";

// Per the plan: chip lists differ by content_type. Both lists end in "other"
// so the user can free-text anything not covered.
const SNAP_REASONS = [
  { key: "inappropriate", label: "Inappropriate or explicit" },
  { key: "harassment", label: "Harassment" },
  { key: "spam", label: "Spam" },
  { key: "violent", label: "Violent" },
  { key: "hate_speech", label: "Hate speech" },
  { key: "other", label: "Something else" },
];

const CHAT_REASONS = [
  { key: "harassment", label: "Harassment" },
  { key: "hate_speech", label: "Hate speech" },
  { key: "threats", label: "Threats" },
  { key: "spam", label: "Spam" },
  { key: "private_info", label: "Sharing private info" },
  { key: "other", label: "Something else" },
];

const FREE_TEXT_MAX = 1000;

export default function ReportModal({
  contentType,            // 'snap' | 'chat_message'
  targetId,               // snap id OR chat message id
  targetLabel,            // optional UI label, e.g. "@alice's snap" or "message from @bob"
  onClose,
  onSubmitted,            // optional callback after a successful submit
}) {
  const [reasons, setReasons] = useState(new Set());
  const [freeText, setFreeText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  const REASON_LIST = contentType === "snap" ? SNAP_REASONS : CHAT_REASONS;

  const toggleReason = (key) => {
    setReasons((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const submit = async () => {
    if (submitting) return;
    if (reasons.size === 0 && !freeText.trim()) {
      setError("Pick a reason or say what's wrong.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const body = {
        content_type: contentType,
        template_reasons: Array.from(reasons),
        free_text: freeText.trim().slice(0, FREE_TEXT_MAX),
      };
      if (contentType === "snap") body.snap = targetId;
      else body.chat_message = targetId;

      const res = await authenticatedFetch(
        `${import.meta.env.VITE_API_URL}/api/reports/`,
        { method: "POST", body: JSON.stringify(body) },
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setSubmitted(true);
        onSubmitted?.(data);
        return;
      }
      // Map known backend payloads to friendly messages. The 409 case still
      // counts as "report on file" from the user's POV, so we treat it as
      // a successful no-op rather than an error.
      if (res.status === 409 && data.detail === "duplicate") {
        setSubmitted(true);
        return;
      }
      if (res.status === 400 && data.detail === "cannot_report_self") {
        setError("You can't report your own posts.");
      } else if (typeof data.detail === "string") {
        { const m = data.detail.replace(/_/g, " "); setError(m.charAt(0).toUpperCase() + m.slice(1)); }
      } else {
        setError("Couldn't send the report. Try again in a moment.");
      }
    } catch {
      setError("Couldn't reach Timetify. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const what = contentType === "snap" ? "snap" : "message";
  return (
    <Sheet title={submitted ? "Thanks for reporting" : `Report this ${what}`} onClose={onClose} size="sm" zIndex={60}>
      {submitted ? (
        // Same for a first report and the 409 duplicate: either way the
        // moderation pipeline already knows about this content.
        <div className="flex flex-col items-start gap-4">
          <span className="w-12 h-12 rounded-full bg-cobalt-light text-cobalt inline-flex items-center justify-center"><Icon name="check" size={22} stroke={2.4} /></span>
          <p className="m-0 text-[15px] text-ink-60">
            We'll review it within about 10 minutes, and email you the assessment when it's ready.
          </p>
          <button type="button" onClick={onClose} className={btnClass("primary")}>Done</button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {targetLabel && <p className="m-0 text-[13px] text-ink-60">Reporting {targetLabel}</p>}
          <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
            <legend className="text-[15px] font-semibold mb-2">What's wrong with it? Pick any that apply.</legend>
            <div className="flex flex-wrap gap-2">
              {REASON_LIST.map((r) => {
                const on = reasons.has(r.key);
                return (
                  <button
                    key={r.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleReason(r.key)}
                    className={`min-h-[40px] px-4 rounded-full text-[15px] transition-colors ${on ? "bg-cobalt text-white" : "bg-white border border-ink-15 text-ink hover:bg-paper"}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div>
            <FieldLabel htmlFor="report-more">Anything else? <span className="font-normal text-ink-60">(optional)</span></FieldLabel>
            <textarea
              id="report-more"
              value={freeText}
              onChange={(e) => setFreeText(e.target.value.slice(0, FREE_TEXT_MAX))}
              rows={3}
              placeholder="Context that would help a moderator"
              className={fieldClass("py-3 resize-none")}
            />
            <p className="m-0 mt-1 text-right font-mono text-xs text-ink-60">{freeText.length}/{FREE_TEXT_MAX}</p>
          </div>
          {error && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">{error}</p>}
          <div className="flex gap-2.5">
            <button type="button" onClick={onClose} className={btnClass("outline")}>Cancel</button>
            <button type="button" onClick={submit} disabled={submitting} className={btnClass("primary", "flex-1")}>
              {submitting ? "Sending…" : "Send report"}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
