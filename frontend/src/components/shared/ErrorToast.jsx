import { useEffect } from "react";
import { Icon } from "./brand";

const ErrorToast = ({ isOpen, onClose }) => {
  useEffect(() => {
    if (!isOpen) return;
    const timer = setTimeout(onClose, 8000);
    return () => clearTimeout(timer);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div role="alert" className="fixed bottom-24 md:bottom-6 right-4 md:right-6 left-4 md:left-auto z-50 flex items-start gap-3 bg-white shadow-float border border-ink-15 pl-4 pr-2 py-3 md:max-w-sm rounded-[22px]">
      <span className="w-2.5 h-2.5 mt-1.5 rounded-full bg-exam shrink-0" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="m-0 text-[15px] font-semibold text-ink">Something went wrong</p>
        <p className="m-0 text-[13px] text-ink-60 mt-0.5 leading-snug">
          We've been told and we're on it. Need a hand?{" "}
          <a href="mailto:help@timetify.net" className="text-cobalt font-semibold hover:text-ink">help@timetify.net</a>
        </p>
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="w-9 h-9 rounded-full inline-flex items-center justify-center text-ink-60 hover:bg-ink-8 shrink-0">
        <Icon name="x" size={16} stroke={2} />
      </button>
    </div>
  );
};

export default ErrorToast;
