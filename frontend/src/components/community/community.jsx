import { Mail01 } from "@untitledui/icons";

const Community = () => {
  const sections = [
    {
      icon: "folder_shared",
      title: "Share only what is yours",
      content: "You own everything you post on Timetify — your schedule, your snaps, your messages. Because of this, you should only post content you have the right to share. Do not repost someone else's schedule or personal information without their permission, and do not copy content from elsewhere unless you have the right to do so. If someone asks you to remove something of theirs that you have shared, please do so. Repeated violations of others' content rights will result in account restrictions.",
    },
    {
      icon: "emoji_language",
      title: "Keep content appropriate for everyone",
      content: "Timetify is used by students of all ages and backgrounds. Do not post sexually explicit content, graphic violence, or anything that a reasonable person would find deeply offensive. We understand that context matters — content shared to raise awareness or for educational purposes is treated differently from content shared to shock or cause harm. When in doubt, ask yourself whether you would be comfortable with your teacher or parent seeing it.",
    },
    {
      icon: "thumbs_up_double",
      title: "Foster real, meaningful connections",
      content: "Do not artificially inflate your friend count, send mass connection requests, or flood chats with repetitive messages. Do not offer anything in exchange for follows, acceptances, or engagement. Timetify is built around genuine schedules and real relationships — gaming these systems undermines the very thing that makes the platform worthwhile. Accounts found to be coordinating fake activity will be removed without warning.",
    },
    {
      icon: "person_alert",
      title: "Be authentic — do not impersonate others",
      content: "You do not need to use your full legal name, but your account must represent a real person, and your information must be accurate. Do not create accounts to impersonate a classmate, teacher, or institution. Do not create secondary accounts to evade a ban or to harass someone after being blocked. If we find that an account exists specifically to deceive or mislead others, we will disable it.",
    },
    {
      icon: "passkey",
      title: "Respect privacy — your own and others'",
      content: "Do not share someone's personal information — telephone number, home address, class schedule, or private messages — without their explicit consent. What people share on Timetify about their time and location is sensitive by nature. Do not screenshot and redistribute private conversations. Do not use availability data to track, pressure, or monitor anyone. If you receive a private snap or message, it remains private.",
    },
    {
      icon: "rule",
      title: "Follow the law, always",
      content: "Timetify is not a platform for organising anything unlawful. Do not use chats or events to coordinate the buying or selling of controlled substances, weapons, or stolen goods. Do not share content that facilitates fraud, identity theft, or academic dishonesty on a large scale. We have zero tolerance for any content that sexually exploits minors — this results in immediate, permanent removal and referral to the relevant authorities.",
    },
    {
      icon: "safety_divider",
      title: "No harassment or hate",
      content: "We remove content that threatens, demeans, or targets someone on the basis of who they are — their race, ethnicity, gender, sexuality, religion, disability, or background. We also remove content designed to humiliate a specific private individual, doxxing attempts, and sustained campaigns of unwanted contact. Public figures and people in the news may be subject to stronger criticism, but even they remain protected from credible threats and targeted hate.",
    },
    {
      icon: "groups_3",
      title: "Help us keep the community strong",
      content: "If you see something that does not belong — harassment, spam, fake accounts, illegal coordination — use the in-app report option or email us directly. We review every report. Please include as much detail as you can: usernames, timestamps, and screenshots. Reports remain confidential. Many issues can also be resolved directly — if someone has posted your content without permission, try asking them to remove it first. If that does not work, we are here to help. Your role in keeping this community safe matters just as much as ours.",
    },
  ];

  return (
    <div className="max-w-[960px] mx-auto flex flex-col gap-10 py-6 md:py-8">
      <section className="text-center flex flex-col gap-3 items-center">
        <span className="font-mono text-xs tracking-[0.08em] uppercase text-ink-60">Guidelines</span>
        <h1 className="t-display m-0 text-[44px] md:text-[64px] leading-none">Community <span className="text-cobalt">guidelines</span></h1>
        <p className="m-0 text-base text-ink-60 max-w-2xl leading-relaxed">
          Timetify is built to be an authentic and safe place for students to connect, coordinate, and study together. Help us keep it that way. By using Timetify, you agree to these guidelines and our terms of service. Overstepping these boundaries may result in content removal, account restrictions, or a permanent ban.
        </p>
        <p className="m-0 text-xs text-ink-60 font-mono">Last updated: {new Date().toLocaleDateString()}</p>
      </section>

      <section className="flex flex-col gap-4">
        {sections.map((section) => (
          <div key={section.title} className="bg-white p-7 rounded-3xl shadow-float flex flex-col md:flex-row gap-5 items-start">
            <span className="shrink-0 w-12 h-12 rounded-full inline-flex items-center justify-center bg-cobalt-light text-cobalt">
              <span className="material-symbols-outlined" aria-hidden="true" style={{ fontSize: 24 }}>{section.icon}</span>
            </span>
            <div className="flex flex-col gap-2">
              <h2 className="t-display m-0 text-2xl leading-tight">{section.title}</h2>
              <p className="m-0 text-base text-ink-60 leading-relaxed">{section.content}</p>
            </div>
          </div>
        ))}
      </section>

      <section className="rounded-3xl p-10 text-center flex flex-col items-center gap-4 bg-cobalt text-sand">
        <span className="font-mono text-xs tracking-[0.08em] uppercase text-sand/70">See something wrong?</span>
        <h2 className="t-display m-0 text-[32px] leading-none">Help us keep Timetify safe</h2>
        <p className="m-0 max-w-lg text-base text-sand/85">
          Each of us plays an important part in this community. If you see content that violates these guidelines, please report it. We have a team that reviews every report and acts quickly. Your report is always confidential.
        </p>
        <a href="mailto:help@timetify.net" className="mt-2 min-h-[52px] px-6 rounded-full bg-sand text-cobalt text-[15px] font-semibold inline-flex items-center gap-2 hover:bg-white">
          <Mail01 className="w-4 h-4" aria-hidden="true" /> Contact us
        </a>
      </section>
    </div>
  );
};

export default Community;
