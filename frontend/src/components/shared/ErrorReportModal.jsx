import { useState } from "react";
import { getLogs } from "../../utils/logger";
import { authenticatedFetch } from "../../utils/api";
import Sheet, { FieldLabel } from "./Sheet";
import { btnClass, fieldClass } from "./ui";

const ErrorReportModal = ({ isOpen, onClose, currentUser }) => {
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState(null); // 'success' | 'error'

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setStatus(null);
    try {
      const response = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/report-error/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description, frontend_logs: getLogs() }),
      });
      if (response.ok) {
        setStatus("success");
        setDescription("");
        setTimeout(() => {
          onClose();
          setStatus(null);
        }, 2000);
      } else {
        setStatus("error");
      }
    } catch (err) {
      console.error("Failed to submit error report:", err);
      setStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Sheet title="Report a problem" onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div>
          <FieldLabel htmlFor="err-what">What happened?</FieldLabel>
          <textarea
            id="err-what"
            rows={5}
            className={fieldClass("py-3 resize-none")}
            placeholder="I tried to add a course and the page froze…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <p className="m-0 px-4 py-3 rounded-2xl bg-paper text-[13px] text-ink-60 leading-relaxed">
          To help us fix it, the report includes your user ID ({currentUser?.id}), your username
          ({currentUser?.username}) and recent app logs.
        </p>
        {status === "success" && <p role="status" className="m-0 px-4 py-3 rounded-2xl bg-due-light text-due text-[15px] font-semibold">Sent. Thank you.</p>}
        {status === "error" && <p role="alert" className="m-0 px-4 py-3 rounded-2xl bg-exam-light text-exam-dark text-[15px]">Couldn't send it. Try again, or email help@timetify.net.</p>}
        <div className="flex gap-2.5">
          <button type="button" onClick={onClose} className={btnClass("outline")}>Cancel</button>
          <button type="submit" disabled={isSubmitting || status === "success"} className={btnClass("primary", "flex-1")}>
            {isSubmitting ? "Sending…" : "Send report"}
          </button>
        </div>
      </form>
    </Sheet>
  );
};

export default ErrorReportModal;
