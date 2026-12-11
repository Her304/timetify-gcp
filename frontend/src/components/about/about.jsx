import { T } from "@/components/shared/brand";

const FEATURES = [
  { icon: "auto_awesome_motion", title: "AI extraction", description: "Upload your syllabus and let our AI handle the scheduling.", bg: T.cobalt, fg: "#fff" },
  { icon: "connect_without_contact", title: "Real-time sync", description: "Instantly see when your friends are free or busy.", bg: T.marigold, fg: T.ink },
];

const About = () => (
  <div className="max-w-[960px] mx-auto flex flex-col gap-10 md:gap-12 py-6 md:py-8">
    <section className="text-center flex flex-col gap-3 items-center">
      <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">About</span>
      <h1 className="t-display m-0 text-[48px] md:text-[64px] leading-none">About <span className="text-cobalt">Timetify</span></h1>
      <p className="m-0 text-lg text-ink-60 max-w-2xl leading-relaxed">
        The social scheduling platform that keeps you and your friends in sync, effortlessly.
      </p>
    </section>

    <section className="bg-white p-8 md:p-10 rounded-3xl shadow-float flex flex-col gap-4">
      <span className="w-12 h-12 rounded-full bg-cobalt-light text-cobalt inline-flex items-center justify-center">
        <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 24 }}>ads_click</span>
      </span>
      <h2 className="t-display m-0 text-[32px] leading-none">Our mission</h2>
      <p className="m-0 text-base text-ink-60 leading-relaxed">
        Staying connected should not be a chore. Timetify bridges individual productivity and social connection: share schedules, discover mutual free time, and plan together.
      </p>
    </section>

    <section className="flex flex-col gap-6">
      <div className="text-center flex flex-col gap-2">
        <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Why Timetify</span>
        <h2 className="t-display m-0 text-[32px] leading-none">Built for the chaotic week</h2>
      </div>
      <div className="grid md:grid-cols-2 gap-5">
        {FEATURES.map((f) => (
          <div key={f.title} className="p-7 bg-white rounded-3xl shadow-float flex flex-col gap-3">
            <span className="w-12 h-12 rounded-full inline-flex items-center justify-center" style={{ background: f.bg, color: f.fg }}>
              <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 24 }}>{f.icon}</span>
            </span>
            <h3 className="t-display m-0 text-2xl leading-tight">{f.title}</h3>
            <p className="m-0 text-[15px] text-ink-60 leading-relaxed">{f.description}</p>
          </div>
        ))}
      </div>
    </section>

    <section className="rounded-3xl p-10 sm:p-12 text-center flex flex-col items-center gap-4 bg-cobalt text-sand">
      <span className="font-mono text-xs tracking-[0.08em] uppercase text-sand/70">Questions?</span>
      <h2 className="t-display m-0 text-[40px] leading-none">We are here to help.</h2>
      <p className="m-0 max-w-lg text-base text-sand/85">
        Our team is always available to help you get the most out of Timetify.
      </p>
      <div className="flex justify-center gap-3 pt-2 flex-wrap">
        <a href="mailto:help@timetify.net" className="min-h-[52px] px-6 rounded-full bg-sand text-cobalt text-[15px] font-semibold inline-flex items-center hover:bg-white">
          Contact us
        </a>
        <a href="https://github.com/Her304/timetify" target="_blank" rel="noopener noreferrer" className="min-h-[52px] px-6 rounded-full border-2 border-sand/70 text-sand text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-white/10">
          <svg width="18" height="18" aria-hidden="true" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path d="M56.7937 84.9688C44.4187 83.4688 35.7 74.5625 35.7 63.0313C35.7 58.3438 37.3875 53.2813 40.2 49.9063C38.9812 46.8125 39.1687 40.25 40.575 37.5313C44.325 37.0625 49.3875 39.0313 52.3875 41.75C55.95 40.625 59.7 40.0625 64.2937 40.0625C68.8875 40.0625 72.6375 40.625 76.0125 41.6563C78.9187 39.0313 84.075 37.0625 87.825 37.5313C89.1375 40.0625 89.325 46.625 88.1062 49.8125C91.1062 53.375 92.7 58.1563 92.7 63.0313C92.7 74.5625 83.9812 83.2813 71.4187 84.875C74.6062 86.9375 76.7625 91.4375 76.7625 96.5938L76.7625 106.344C76.7625 109.156 79.1062 110.75 81.9187 109.625C98.8875 103.156 112.2 86.1875 112.2 65.1875C112.2 38.6563 90.6375 17 64.1062 17C37.575 17 16.2 38.6562 16.2 65.1875C16.2 86 29.4187 103.25 47.2312 109.719C49.7625 110.656 52.2 108.969 52.2 106.438L52.2 98.9375C50.8875 99.5 49.2 99.875 47.7 99.875C41.5125 99.875 37.8562 96.5 35.2312 90.2188C34.2 87.6875 33.075 86.1875 30.9187 85.9063C29.7937 85.8125 29.4187 85.3438 29.4187 84.7813C29.4187 83.6563 31.2937 82.8125 33.1687 82.8125C35.8875 82.8125 38.2312 84.5 40.6687 87.9688C42.5437 90.6875 44.5125 91.9063 46.8562 91.9063C49.2 91.9063 50.7 91.0625 52.8562 88.9063C54.45 87.3125 55.6687 85.9063 56.7937 84.9688Z" fill="currentColor"/>
                </svg> View on GitHub
        </a>
      </div>
    </section>
  </div>
);

export default About;
