import { useState } from "react";
import { Mail01 } from "@untitledui/icons";
import { T, Icon } from "@/components/shared/brand";

import { FAQ_SECTIONS } from "./faqData";

function StepShot({ src, name, video }) {
  const [errored, setErrored] = useState(false);
  return (
    <div className="mt-4 rounded-2xl overflow-hidden border border-ink-15 bg-paper max-w-2xl">
      {errored ? (
        <div className="aspect-video flex flex-col items-center justify-center gap-2 p-6 text-center">
          <Icon name="cam" size={20} color={T.ink60} />
          <p className="m-0 text-xs leading-relaxed text-ink-60 font-mono">
            {video ? `Couldn't load ${name}` : `Drop ${name} in frontend/public/help/`}
          </p>
        </div>
      ) : video ? (
        <video src={src} controls playsInline className="w-full block" onError={() => setErrored(true)} />
      ) : (
        <img src={src} alt="" onError={() => setErrored(true)} className="w-full block" />
      )}
    </div>
  );
}

function FaqItem({ q, a, shot }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-b border-ink-15 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full min-h-[56px] flex items-center justify-between gap-4 py-4 text-left"
        aria-expanded={open}
      >
        <span className="text-base sm:text-[17px] text-ink font-semibold leading-snug">{q}</span>
        <span
          className="w-9 h-9 rounded-full bg-paper inline-flex items-center justify-center shrink-0 transition-transform duration-200"
          style={{ transform: open ? "rotate(180deg)" : "none" }}
          aria-hidden="true"
        >
          <Icon name="chevD" size={18} color={T.ink} stroke={2} />
        </span>
      </button>
      {open && (
        <div className="pb-6 -mt-1">
          <p className="m-0 text-[15px] text-ink-60 leading-relaxed max-w-2xl">{a}</p>
          {shot && <StepShot src={shot.src} name={shot.name} video={shot.video} />}
        </div>
      )}
    </div>
  );
}

function FaqSection({ id, label, items }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="bg-white p-7 sm:p-9 rounded-3xl shadow-float scroll-mt-24">
      <h2 id={`${id}-h`} className="t-display m-0 text-2xl">{label}</h2>
      <div className="mt-1">
        {items.map((item) => <FaqItem key={item.q} {...item} />)}
      </div>
    </section>
  );
}

const Help = () => (
  <div className="max-w-[960px] mx-auto flex flex-col gap-8 py-6 md:py-8">
    <section className="text-center flex flex-col gap-3 items-center">
      <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Help centre</span>
      <h1 className="t-display m-0 text-[44px] md:text-[64px] leading-none">How can we <span className="text-cobalt">help</span>?</h1>
      <p className="m-0 text-base text-ink-60 max-w-2xl leading-relaxed">
        Everything you need in order to set up your classes, friends, and events on Timetify. If you cannot find what you are looking for here, please scroll down to reach our team.
      </p>
    </section>

    <nav className="flex flex-wrap justify-center gap-2" aria-label="Help topics">
      {FAQ_SECTIONS.map((s) => (
        <a key={s.id} href={`#${s.id}`} className="min-h-[40px] px-4 rounded-full text-[15px] font-semibold bg-white border border-ink-15 text-ink inline-flex items-center hover:bg-paper">
          {s.label}
        </a>
      ))}
    </nav>

    <div className="flex flex-col gap-5">
      {FAQ_SECTIONS.map((section) => <FaqSection key={section.id} {...section} />)}
    </div>

    <section aria-labelledby="help-contact" className="bg-white p-8 md:p-10 rounded-3xl shadow-float flex flex-col gap-4">
      <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Still stuck?</span>
      <h2 id="help-contact" className="t-display m-0 text-[32px] leading-none">Questions, bugs, ideas</h2>
      <p className="m-0 text-base text-ink-60 leading-relaxed">
        Whether you have a question, a feature request, or need to report a bug, we are ready to assist you.
      </p>
      <div className="flex flex-col gap-3 pt-1">
        <a href="mailto:help@timetify.net" className="flex items-center gap-4 p-4 bg-paper rounded-2xl hover:bg-chip transition-colors">
          <span className="w-12 h-12 rounded-full bg-cobalt text-white inline-flex items-center justify-center shrink-0">
            <Mail01 className="w-5 h-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex flex-col">
            <span className="text-[13px] text-ink-60">Email</span>
            <span className="text-base font-semibold">help@timetify.net</span>
          </span>
        </a>
        <a href="https://github.com/Her304/timetify" target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 p-4 bg-paper rounded-2xl hover:bg-chip transition-colors">
          <span className="w-12 h-12 rounded-full bg-ink inline-flex items-center justify-center shrink-0">
            <svg width="22" height="22" aria-hidden="true" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M56.7937 84.9688C44.4187 83.4688 35.7 74.5625 35.7 63.0313C35.7 58.3438 37.3875 53.2813 40.2 49.9063C38.9812 46.8125 39.1687 40.25 40.575 37.5313C44.325 37.0625 49.3875 39.0313 52.3875 41.75C55.95 40.625 59.7 40.0625 64.2937 40.0625C68.8875 40.0625 72.6375 40.625 76.0125 41.6563C78.9187 39.0313 84.075 37.0625 87.825 37.5313C89.1375 40.0625 89.325 46.625 88.1062 49.8125C91.1062 53.375 92.7 58.1563 92.7 63.0313C92.7 74.5625 83.9812 83.2813 71.4187 84.875C74.6062 86.9375 76.7625 91.4375 76.7625 96.5938L76.7625 106.344C76.7625 109.156 79.1062 110.75 81.9187 109.625C98.8875 103.156 112.2 86.1875 112.2 65.1875C112.2 38.6563 90.6375 17 64.1062 17C37.575 17 16.2 38.6562 16.2 65.1875C16.2 86 29.4187 103.25 47.2312 109.719C49.7625 110.656 52.2 108.969 52.2 106.438L52.2 98.9375C50.8875 99.5 49.2 99.875 47.7 99.875C41.5125 99.875 37.8562 96.5 35.2312 90.2188C34.2 87.6875 33.075 86.1875 30.9187 85.9063C29.7937 85.8125 29.4187 85.3438 29.4187 84.7813C29.4187 83.6563 31.2937 82.8125 33.1687 82.8125C35.8875 82.8125 38.2312 84.5 40.6687 87.9688C42.5437 90.6875 44.5125 91.9063 46.8562 91.9063C49.2 91.9063 50.7 91.0625 52.8562 88.9063C54.45 87.3125 55.6687 85.9063 56.7937 84.9688Z" fill="white"/>
                </svg>
          </span>
          <span className="min-w-0 flex flex-col">
            <span className="text-[13px] text-ink-60">GitHub</span>
            <span className="text-base font-semibold">Check our repository</span>
          </span>
        </a>
      </div>
    </section>
  </div>
);

export default Help;
