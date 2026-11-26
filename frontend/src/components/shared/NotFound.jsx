import { Link } from "react-router-dom";
import { btnClass } from "./ui";

const NotFound = () => (
  <div className="flex flex-col items-center justify-center min-h-[70vh] text-center px-4">
    <span className="font-mono text-xs tracking-[0.06em] uppercase text-ink-60">Error 404</span>
    <h1 className="t-display m-0 mt-2 text-[56px] sm:text-[80px] leading-none">This page is lost.</h1>
    <p className="m-0 text-base text-ink-60 max-w-md mt-5 leading-relaxed">
      Looks like a wrong turn.{" "}
      <Link className="font-semibold text-cobalt hover:text-ink" to="/register">Make an account</Link>
      {" "}or{" "}
      <Link className="font-semibold text-cobalt hover:text-ink" to="/login">sign in</Link>
      {" "}to put your timetable together.
    </p>
    <Link to="/" className={btnClass("primary", "mt-7 min-h-[52px] px-6")}>Back home</Link>
  </div>
);

export default NotFound;
