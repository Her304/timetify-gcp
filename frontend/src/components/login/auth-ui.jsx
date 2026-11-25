import { Link } from "react-router-dom";
import { Wordmark } from "@/components/shared/brand";

// Shared pieces for the signed-out account screens (sign in, sign up, password
// reset). Layout follows the design's split screen: the form on sand on the
// left, a cobalt panel with the app mark and "Where your weeks overlap." on the
// right. The panel is decorative, so it's aria-hidden and drops below md.

export function AuthLayout({ eyebrow, title, intro, children }) {
  return (
    <div className="min-h-screen box-border p-3 bg-sand text-ink flex gap-3">
      <section className="flex-1 min-w-0 flex flex-col gap-10 px-4 pt-5 pb-10 sm:px-10 sm:pt-7">
        <Link to="/" aria-label="Timetify home" className="self-start">
          <Wordmark withMark size={23} />
        </Link>
        <div className="flex-1 flex items-center">
          <div className="w-full max-w-[440px] flex flex-col gap-[22px]">
            {eyebrow && (
              <p className="m-0 -mb-2 font-mono text-xs uppercase tracking-[0.08em] text-ink-60">{eyebrow}</p>
            )}
            <h1 className="t-display m-0 text-[48px] sm:text-[72px] leading-[0.95]">{title}</h1>
            {intro && <p className="m-0 text-lg leading-normal text-ink-60">{intro}</p>}
            {children}
          </div>
        </div>
      </section>
      <section
        aria-hidden="true"
        className="hidden md:block flex-1 min-h-[560px] relative overflow-hidden rounded-[28px] bg-cobalt"
      >
        <img src="/brand/icon.svg" alt="" className="absolute inset-0 w-full h-full object-cover block" />
        <p className={`t-display absolute left-8 bottom-7 m-0 text-[40px] leading-none text-sand bg-cobalt px-4 py-2.5 rounded-[14px]`}>
          Where your weeks<br />overlap.
        </p>
      </section>
    </div>
  );
}

const errorText = (err) => (Array.isArray(err) ? err[0] : err);

// Label above a 48px input, optional hint below. An error stacks under the
// hint so the hint stays readable while the field is being fixed.
export function AuthField({ id, label, hint, error, className = "", ...inputProps }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  return (
    <div className={`flex flex-col gap-1.5 min-w-0 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errId].filter(Boolean).join(" ") || undefined}
        className={`min-h-[48px] w-full box-border px-3.5 rounded-xl border-[1.5px] bg-white text-ink text-base outline-none transition-colors placeholder:text-ink-40 focus:border-cobalt focus:ring-2 focus:ring-cobalt/20 ${
          error ? "border-exam" : "border-ink-15"
        }`}
        {...inputProps}
      />
      {hint && <p id={hintId} className="m-0 text-[13px] text-ink-60">{hint}</p>}
      {error && <p id={errId} className="m-0 text-[13px] font-medium text-exam-dark">{errorText(error)}</p>}
    </div>
  );
}

export function FormAlert({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="px-4 py-3 rounded-xl bg-exam-light text-exam-dark text-[15px] font-medium">
      {children}
    </div>
  );
}

export function Spinner() {
  return (
    <svg aria-hidden="true" className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const PRIMARY =
  "w-full min-h-[56px] box-border px-[18px] rounded-full bg-cobalt text-white text-[17px] font-semibold inline-flex items-center justify-center gap-2 transition-colors hover:bg-cobalt-dark disabled:opacity-60 disabled:cursor-not-allowed";

export function AuthSubmit({ busy, busyLabel, children, ...props }) {
  return (
    <button type="submit" disabled={busy} className={PRIMARY} {...props}>
      {busy ? (<><Spinner />{busyLabel}</>) : children}
    </button>
  );
}

// Primary-styled navigation (e.g. "Request a new link") — a real link, not a
// button wrapped in a link.
export function AuthLinkButton({ to, children }) {
  return <Link to={to} className={PRIMARY}>{children}</Link>;
}

export function AuthFootnote({ children }) {
  return <p className="m-0 text-[15px] text-ink-60">{children}</p>;
}

export function TextLink({ to, children }) {
  return (
    <Link to={to} className="font-semibold text-cobalt hover:text-ink transition-colors">
      {children}
    </Link>
  );
}
