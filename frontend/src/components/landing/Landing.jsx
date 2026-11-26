import { useRef, useState, useEffect } from 'react';
import {
  motion as Motion,
  useScroll,
  useTransform,
  useMotionValueEvent,
  AnimatePresence,
  useInView,
} from 'framer-motion';
import { T as BRAND, COURSE_COLORS, DISPLAY, eventColor } from '@/components/shared/tokens';
import { Icon, Lens, LogoMark, Marker } from '@/components/shared/brand';
// Landing-local palette, resolved to the Overprint roles (tokens.js).
const T = {
  cobalt: BRAND.cobalt,
  cobaltLt: BRAND.cobaltLt,
  friend: BRAND.friend,
  marigold: BRAND.marigold,
  marigoldLt: BRAND.marigoldLt,
  marigoldDk: BRAND.marigoldDk,
  due: BRAND.due,
  dueLt: BRAND.dueLt,
  ink: BRAND.ink,
  ink60: BRAND.ink60,
  ink40: BRAND.ink40,
  ink15: BRAND.ink15,
  ink08: BRAND.ink08,
  cream: BRAND.cream,
  paper: BRAND.paper,
  sand: BRAND.sand,
};
const course = (key) => COURSE_COLORS.find((c) => c.key === key).bg;

// ─── HERO ─────────────────────────────────────────────────────────────────────

const chatMessages = [
  { id: 1, author: 'maya', text: 'ok we NEED to actually hang out this week 😤', mine: false, at: 0.04 },
  { id: 2, author: 'alex', text: 'yes!! but i have class mon, wed, fri until 3pm', mine: false, at: 0.09 },
  { id: 3, author: 'me', text: 'same lol. and i work tues + thurs', mine: true, at: 0.13 },
  { id: 4, author: 'jayden', text: 'is friday evening free for everyone?', mine: false, at: 0.17 },
  { id: 5, author: 'priya', text: 'noooo i have lab friday until 5 😭', mine: false, at: 0.21 },
  { id: 6, author: 'alex', text: 'thursday evening then?', mine: false, at: 0.25 },
  { id: 7, author: 'me', text: 'alex i literally just said i work thursday 💀', mine: true, at: 0.29 },
];

const agreeMessages = [
  { id: 1, author: 'maya', text: 'yes!!! 🎉', mine: false, at: 0.82 },
  { id: 2, author: 'priya', text: '✅', mine: false, at: 0.84 },
  { id: 3, author: 'jayden', text: '👍🙌', mine: false, at: 0.86 },
  { id: 4, author: 'alex', text: "FINALLY. let's go", mine: false, at: 0.88 },
  { id: 5, author: 'maya', text: "ok who's getting snacks 👀", mine: false, at: 0.90 },
  { id: 6, author: 'me', text: 'i got drinks 🥤', mine: true, at: 0.92 },
  { id: 7, author: 'priya', text: "i'll bring chips + dip", mine: false, at: 0.94 },
  { id: 8, author: 'jayden', text: "this is already the best plan we've ever made lol", mine: false, at: 0.96 },
];

// Friends are always the friend coral.
const authorColors = { maya: T.friend, alex: T.friend, jayden: T.friend, priya: T.friend };

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Classes are light course colours with ink text; events are solid with
// white text (the same rule as the app).
const calBlocks = [
  { day: 0, start: 9, end: 15, label: 'Classes', color: course('cornflower') },
  { day: 1, start: 10, end: 17, label: 'Work', color: eventColor('brass'), event: true },
  { day: 2, start: 9, end: 15, label: 'Classes', color: course('cornflower') },
  { day: 3, start: 10, end: 17, label: 'Work', color: eventColor('brass'), event: true },
  { day: 4, start: 9, end: 15, label: 'Classes', color: course('cornflower') },
  { day: 4, start: 15, end: 19, label: 'Lab', color: course('mint') },
  { day: 6, start: 12, end: 14, label: 'Brunch 🥞', color: eventColor('berry'), event: true },
];

const hangoutBlock = { day: 5, start: 16, end: 19, label: 'Hangout! 🎉', isEvent: true };

const MIN_H = 8;
const MAX_H = 20;
const TOTAL_H = MAX_H - MIN_H;

const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;

function TimetableView({ blockReveal, hangoutReveal, compact = false }) {
  const cellPx = compact ? 19 : 36;
  const gridLabels = compact ? [8, 12, 16, 20] : [8, 10, 12, 14, 16, 18, 20];

  return (
    <div
      style={{
        background: T.paper,
        borderRadius: 18,
        overflow: 'hidden',
        border: `1px solid ${T.ink15}`,
        boxShadow: '0 8px 40px rgba(23,22,26,0.12)',
        width: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: `1px solid ${T.ink08}` }}>
        <LogoMark size={24} />
        <span style={{ fontFamily: "'Jost', sans-serif", fontSize: 14, fontWeight: 600, color: T.ink }}>timetify</span>
        <span style={{ marginLeft: 'auto', fontFamily: "'DM Mono', monospace", fontSize: 9, color: T.ink60, letterSpacing: 1, textTransform: 'uppercase' }}>This week</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '36px repeat(7, 1fr)', padding: '0 10px' }}>
        <div />
        {days.map((d, i) => (
          <div
            key={d}
            style={{
              textAlign: 'center',
              padding: '8px 0 6px',
              fontFamily: "'DM Mono', monospace",
              fontSize: 9,
              fontWeight: 500,
              letterSpacing: 1.2,
              color: i === 5 ? T.cobalt : T.ink60,
              textTransform: 'uppercase',
            }}
          >
            {d}
          </div>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '36px repeat(7, 1fr)',
          padding: '0 10px 10px',
          position: 'relative',
          height: TOTAL_H * cellPx,
        }}
      >
        <div style={{ position: 'relative' }}>
          {gridLabels.map((h) => (
            <div
              key={h}
              style={{
                position: 'absolute',
                top: (h - MIN_H) * cellPx - 6,
                right: 6,
                fontFamily: "'DM Mono', monospace",
                fontSize: 8,
                color: T.ink60,
                letterSpacing: 0.4,
                whiteSpace: 'nowrap',
              }}
            >
              {hourLabel(h)}
            </div>
          ))}
        </div>

        {gridLabels.map((h) => (
          <div
            key={h}
            style={{
              position: 'absolute',
              left: 36,
              right: 10,
              top: (h - MIN_H) * cellPx,
              height: 1,
              background: T.ink08,
            }}
          />
        ))}

        {days.map((_, di) => (
          <div key={di} style={{ position: 'relative' }}>
            {calBlocks
              .filter((b) => b.day === di)
              .map((b, bi) => {
                const top = (b.start - MIN_H) * cellPx;
                const h = (b.end - b.start) * cellPx - 2;
                return (
                  <Motion.div
                    key={bi}
                    initial={{ scaleY: 0, opacity: 0 }}
                    animate={{ scaleY: blockReveal > 0.1 ? 1 : 0, opacity: blockReveal > 0.1 ? 1 : 0 }}
                    transition={{ duration: 0.45, delay: di * 0.07 + bi * 0.03, ease: [0.22, 1, 0.36, 1] }}
                    style={{
                      position: 'absolute',
                      left: 2,
                      right: 2,
                      top,
                      height: h,
                      borderRadius: 6,
                      background: b.color,
                      padding: '4px 5px',
                      overflow: 'hidden',
                      transformOrigin: 'top center',
                    }}
                  >
                    <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 9, fontWeight: 600, color: b.event ? '#fff' : T.ink, lineHeight: 1.2, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
                      {b.label}
                    </div>
                  </Motion.div>
                );
              })}

            {di === hangoutBlock.day && (
              <Motion.div
                initial={{ scaleY: 0, opacity: 0 }}
                animate={{ scaleY: hangoutReveal > 0.05 ? 1 : 0, opacity: hangoutReveal > 0.05 ? 1 : 0 }}
                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'absolute',
                  left: 2,
                  right: 2,
                  top: (hangoutBlock.start - MIN_H) * cellPx,
                  height: (hangoutBlock.end - hangoutBlock.start) * cellPx - 2,
                  borderRadius: 6,
                  background: T.cobalt,
                  padding: '6px 5px',
                  transformOrigin: 'top center',
                  boxShadow: '0 4px 14px rgba(30,72,184,0.35)',
                  zIndex: 2,
                }}
              >
                <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 10, fontWeight: 600, color: '#fff', lineHeight: 1.2 }}>
                  {hangoutBlock.label}
                </div>
                <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, color: 'rgba(255,255,255,0.7)', marginTop: 2 }}>
                  16:00–19:00
                </div>
              </Motion.div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function HeroSection() {
  const containerRef = useRef(null);
  const [progress, setProgress] = useState(0);
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 1024);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 1024);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);

  const chatEndRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start start', 'end end'],
  });

  const animProgress = useTransform(scrollYProgress, [0, 0.85, 1], [0, 1, 1]);
  const heroExitOpacity = useTransform(scrollYProgress, [0.85, 1], [1, 0]);

  // Dark backdrop during the chaotic chat, brightening to cream as timetable resolves.
  const heroBg = useTransform(animProgress, [0.50, 0.62], [T.ink, T.cream]);

  // "we all suffer..." h1 bridges chat → timetable on the dark background.
  const interstitialOpacity = useTransform(animProgress, [0.36, 0.44, 0.54, 0.60], [0, 1, 1, 0]);
  const interstitialY = useTransform(animProgress, [0.36, 0.44], ['24px', '0px']);

  useMotionValueEvent(animProgress, 'change', (v) => setProgress(v));

  const chatOpacity = useTransform(animProgress, [0.33, 0.41], [1, 0]);
  const chatY = useTransform(animProgress, [0.33, 0.41], ['0px', '-48px']);

  // Table layer container fades in
  const tableOpacity = useTransform(animProgress, [0.62, 0.68], [0, 1]);
  const tableScaleY = useTransform(animProgress, [0.62, 0.68], [0.04, 1]);

  // 1. Wordmark appears first
  const wordmarkOpacity = useTransform(animProgress, [0.64, 0.70], [0, 1]);
  const wordmarkY = useTransform(animProgress, [0.64, 0.70], ['16px', '0px']);

  // 2. Timetable slides up after wordmark (~1s scroll gap)
  const timetableOpacity = useTransform(animProgress, [0.71, 0.77], [0, 1]);
  const timetableY = useTransform(animProgress, [0.71, 0.77], ['24px', '0px']);

  // 3. Chatroom slides up after timetable
  const myMsgOpacity = useTransform(animProgress, [0.79, 0.85], [0, 1]);
  const myMsgY = useTransform(animProgress, [0.79, 0.85], ['24px', '0px']);

  const blockReveal = Math.max(0, Math.min(1, (progress - 0.73) / 0.08));
  const hangoutReveal = Math.max(0, Math.min(1, (progress - 0.80) / 0.05));

  const visibleChat = chatMessages.filter((m) => progress >= m.at);
  const visibleAgree = agreeMessages.filter((m) => progress >= m.at);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [visibleAgree.length]);

  const showChat = progress < 0.50;
  const showTable = progress > 0.60;


  return (
    <div ref={containerRef} style={{ height: '580vh', position: 'relative' }}>
      <Motion.div
        style={{
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: heroBg,
          opacity: heroExitOpacity,
        }}
      >


        {/* ── INTERSTITIAL H1 (bridge between chat & timetable) ── */}
        <Motion.div
          style={{
            opacity: interstitialOpacity,
            y: interstitialY,
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '80px 32px',
            pointerEvents: 'none',
          }}
        >
          <div style={{ textAlign: 'center', maxWidth: 880 }}>
            <div
              style={{
                fontFamily: "'DM Mono', monospace",
                fontSize: 11,
                letterSpacing: 2,
                textTransform: 'uppercase',
                color: 'rgba(244,239,228,0.65)',
                marginBottom: 18,
              }}
            >
              Every. Single. Week.
            </div>
            <h2
              style={{
                ...DISPLAY,
                fontSize: 'clamp(34px, 5.5vw, 64px)',
                color: T.sand,
                lineHeight: 1.08,
                margin: 0,
              }}
            >
              We all struggle to{' '}
              <span style={{ color: T.marigold }}>find a free time</span>.
            </h2>
            {/* The h1 carries the brand voice but no search signal — nobody
                types "coming up a free timeslot" into Google. This subhead says
                plainly what the product is, in the same layer so it animates
                with the headline and stays genuinely visible to readers. */}
            <p
              style={{
                fontFamily: "'Jost', sans-serif",
                fontSize: 'clamp(15px, 2vw, 19px)',
                fontWeight: 300,
                color: 'rgba(244,239,228,0.8)',
                lineHeight: 1.5,
                letterSpacing: '-0.2px',
                maxWidth: 620,
                margin: '22px auto 0',
              }}
            >
              Timetify is a free class schedule app for students. Share your
              timetable with friends and find a time everyone&apos;s actually free.
            </p>
          </div>
        </Motion.div>

        {/* ── CHAT LAYER ── */}
        <Motion.div
          style={{
            opacity: chatOpacity,
            y: chatY,
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '80px 20px 40px',
            pointerEvents: showChat ? 'auto' : 'none',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 420,
              background: T.paper,
              borderRadius: 24,
              boxShadow: '0 8px 48px rgba(23,22,26,0.12)',
              border: `1px solid ${T.ink15}`,
              overflow: 'hidden',
            }}
          >
            {/* chat header */}
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${T.ink08}`, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ display: 'flex', position: 'relative', width: 38, height: 24, flexShrink: 0 }}>
                {['maya', 'alex', 'jayden'].map((name, i) => (
                  <div
                    key={name}
                    style={{
                      position: 'absolute',
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: authorColors[name],
                      border: `2px solid ${T.paper}`,
                      left: i * 11,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: "'Fraunces', Georgia, serif",
                      fontSize: 9,
                      fontWeight: 600,
                      color: T.ink,
                      zIndex: 3 - i,
                    }}
                  >
                    {name[0]}
                  </div>
                ))}
              </div>
              <div>
                <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 13, fontWeight: 600, color: T.ink, lineHeight: 1.2 }}>the crew 🤙</div>
                <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 10, color: T.ink40 }}>maya, alex, jayden, priya</div>
              </div>
            </div>

            {/* messages */}
            <div
              style={{
                padding: '10px 12px',
                minHeight: 300,
                maxHeight: 400,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                overflowY: 'hidden',
                justifyContent: 'flex-end',
              }}
            >
              <AnimatePresence initial={false}>
                {visibleChat.map((msg) => (
                  <Motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                    style={{ display: 'flex', flexDirection: 'column', alignItems: msg.mine ? 'flex-end' : 'flex-start' }}
                  >
                    {!msg.mine && (
                      <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, color: T.ink40, letterSpacing: 0.5, marginBottom: 2, marginLeft: 2 }}>
                        {msg.author}
                      </div>
                    )}
                    <div
                      style={{
                        background: msg.mine ? T.cobalt : '#fff',
                        border: msg.mine ? 'none' : `1px solid ${T.ink15}`,
                        color: msg.mine ? '#fff' : T.ink,
                        borderRadius: msg.mine ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        padding: '7px 12px',
                        fontFamily: "'Jost', sans-serif",
                        fontSize: 13,
                        lineHeight: 1.45,
                        maxWidth: '80%',
                      }}
                    >
                      {msg.text}
                    </div>
                  </Motion.div>
                ))}

              </AnimatePresence>

              {visibleChat.length === 0 && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: T.ink60, fontFamily: "'Jost', sans-serif", fontSize: 13 }}>
                  Scroll down ↓
                </div>
              )}
            </div>
          </div>
        </Motion.div>

        {/* ── TIMETABLE + AGREEMENT LAYER ── */}
        <Motion.div
          style={{
            opacity: tableOpacity,
            scaleY: tableScaleY,
            transformOrigin: 'center center',
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: isMobile ? 'flex-start' : 'center',
            padding: isMobile ? '60px 16px 16px' : '80px 20px 32px',
            gap: isMobile ? 10 : 16,
            pointerEvents: showTable ? 'auto' : 'none',
          }}
        >
          {/* wordmark */}
          <Motion.div style={{ opacity: wordmarkOpacity, y: wordmarkY, display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
            <LogoMark size={40} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontFamily: "'Jost', sans-serif", fontSize: 30, fontWeight: 600, color: T.ink, lineHeight: 1 }}>
                timetify
              </span>
              <span style={{ fontFamily: "'Jost', sans-serif", fontSize: 13, color: T.ink60, letterSpacing: '-0.1px' }}>
                Stop the thread. Find a time in seconds.
              </span>
            </div>
          </Motion.div>

          {/* timetable + chatroom (side-by-side desktop, stacked mobile) */}
          <div
            style={{
              display: 'flex',
              flexDirection: isMobile ? 'column' : 'row',
              flexWrap: isMobile ? undefined : 'wrap',
              gap: isMobile ? 10 : 20,
              width: '100%',
              maxWidth: isMobile ? 600 : 1080,
              alignItems: 'stretch',
              justifyContent: 'center',
              flex: isMobile ? 1 : undefined,
              minHeight: 0,
            }}
          >
            <Motion.div style={{ flex: isMobile ? '0 0 auto' : '1 1 320px', minWidth: 0, opacity: timetableOpacity, y: timetableY }}>
              <TimetableView blockReveal={blockReveal} hangoutReveal={hangoutReveal} compact={isMobile} />
            </Motion.div>

            <Motion.div
              style={{
                opacity: myMsgOpacity,
                y: myMsgY,
                flex: isMobile ? 1 : '1 1 280px',
                maxWidth: isMobile ? undefined : 420,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              <div
                style={{
                  background: T.paper,
                  borderRadius: 16,
                  border: `1px solid ${T.ink15}`,
                  boxShadow: '0 8px 28px rgba(23,22,26,0.08)',
                  overflow: 'hidden',
                  display: 'flex',
                  flexDirection: 'column',
                  flex: 1,
                }}
              >
                {/* chat header */}
                <div style={{ padding: '10px 14px', borderBottom: `1px solid ${T.ink08}`, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', position: 'relative', width: 34, height: 22, flexShrink: 0 }}>
                    {['maya', 'alex', 'jayden'].map((name, i) => (
                      <div
                        key={name}
                        style={{
                          position: 'absolute',
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: authorColors[name],
                          border: `2px solid ${T.paper}`,
                          left: i * 10,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontFamily: "'Fraunces', Georgia, serif",
                          fontSize: 8,
                          fontWeight: 600,
                          color: T.ink,
                          zIndex: 3 - i,
                        }}
                      >
                        {name[0]}
                      </div>
                    ))}
                  </div>
                  <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 12, fontWeight: 600, color: T.ink, lineHeight: 1.2 }}>the crew 🤙</div>
                </div>

                <div
                  style={{
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    flex: 1,
                    overflowY: 'auto',
                  }}
                >
                  {/* "me" message */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <div
                      style={{
                        background: T.cobalt,
                        color: '#fff',
                        borderRadius: '16px 16px 4px 16px',
                        padding: '7px 12px',
                        fontFamily: "'Jost', sans-serif",
                        fontSize: 12.5,
                        lineHeight: 1.45,
                        maxWidth: '85%',
                      }}
                    >
                      saturday 4pm good for everyone? 🤞
                    </div>
                  </div>

                  {/* agreement messages — same style as before-chat */}
                  <AnimatePresence initial={false}>
                    {visibleAgree.map((msg) => (
                      <Motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                        style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
                      >
                        <div style={{ fontFamily: "'DM Mono', monospace", fontSize: 8, color: T.ink40, letterSpacing: 0.5, marginBottom: 2, marginLeft: 2 }}>
                          {msg.author}
                        </div>
                        <div style={{
                          background: '#fff',
                          border: `1px solid ${T.ink15}`,
                          color: T.ink,
                          borderRadius: '16px 16px 16px 4px',
                          padding: '7px 12px',
                          fontFamily: "'Jost', sans-serif",
                          fontSize: 12.5,
                          lineHeight: 1.45,
                          maxWidth: '85%',
                        }}>
                          {msg.text}
                        </div>
                      </Motion.div>
                    ))}
                  </AnimatePresence>

                  {progress >= 0.97 && (
                    <Motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.15 }}
                      style={{
                        alignSelf: 'center',
                        marginTop: 20,
                        background: T.dueLt,
                        borderRadius: 99,
                        padding: '6px 16px',
                        fontFamily: "'Jost', sans-serif",
                        fontSize: 12,
                        fontWeight: 600,
                        color: T.due,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: T.due, display: 'inline-block' }} />
                      Everyone&apos;s going
                    </Motion.div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              </div>
            </Motion.div>
          </div>
        </Motion.div>
      </Motion.div>
    </div>
  );
}

// ─── FEATURES ─────────────────────────────────────────────────────────────────

const features = [
  {
    icon: <Lens size={22} />,
    title: 'Find a time, fast',
    desc: "Timetify looks at everyone's schedule and shows the times that work. No more \"when are you free?\" threads.",
    accentBg: T.marigold,
  },
  {
    icon: <Marker kind="invite" size={20} color={T.ink} />,
    title: 'Send the invite',
    desc: "Create an event and invite friends in seconds. They get a notification, say yes or no, and you're done.",
    accentBg: T.marigoldLt,
  },
  {
    icon: <Icon name="msg" size={22} color="#fff" stroke={2} />,
    title: 'Chat comes built in',
    desc: 'Every event gets a group chat. Sort out the details, share the plan and hype each other up, all in one place.',
    accentBg: T.cobalt,
  },
  {
    icon: <Marker kind="class" size={18} color={T.friend} />,
    title: "See who's free now",
    desc: "A dot next to friends' names shows when they're between classes or have a free block. Spontaneous plans, easy.",
    accentBg: T.cobaltLt,
  },
  {
    icon: <Icon name="cam" size={22} color="#fff" stroke={2} />,
    title: 'Snap your moments',
    desc: 'Share quick photo and video snaps with friends. They stay with your classes and friend groups. No algorithm, just your people.',
    accentBg: T.ink,
  },
];

function FeatureCard({ feature, index }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <Motion.div
      ref={ref}
      initial={{ opacity: 0, y: 28 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, delay: index * 0.08, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ boxShadow: '0 8px 32px rgba(23,22,26,0.1)', y: -2 }}
      style={{
        background: '#fff',
        borderRadius: 24,
        padding: '28px 28px',
        boxShadow: '0 6px 20px rgba(23,22,26,0.10)',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        transition: 'box-shadow 0.2s',
        cursor: 'default',
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 14,
          background: feature.accentBg,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 24,
        }}
      >
        {feature.icon}
      </div>
      <div>
        <div
          style={{
            ...DISPLAY,
            fontSize: 22,
            color: T.ink,
            lineHeight: 1.2,
            marginBottom: 6,
          }}
        >
          {feature.title}
        </div>
        <p style={{ fontFamily: "'Jost', sans-serif", fontSize: 14, color: T.ink60, lineHeight: 1.55, margin: 0 }}>
          {feature.desc}
        </p>
      </div>
    </Motion.div>
  );
}

function MiniScheduleDemo() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });

  const friends = [
    { name: 'Maya', free: true },
    { name: 'Alex', free: false },
    { name: 'Jayden', free: true },
    { name: 'Priya', free: true },
    { name: 'Sam', free: false },
  ];

  return (
    <Motion.div
      ref={ref}
      initial={{ opacity: 0, y: 32 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      style={{
        background: '#fff',
        borderRadius: 24,
        boxShadow: '0 6px 20px rgba(23,22,26,0.10)',
        padding: 24,
        maxWidth: 360,
        margin: '0 auto',
      }}
    >
      <div
        style={{
          fontFamily: "'DM Mono', monospace",
          fontSize: 10,
          letterSpacing: 1.2,
          color: T.ink60,
          textTransform: 'uppercase',
          marginBottom: 14,
        }}
      >
        Free right now
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {friends.map((f, i) => (
          <Motion.div
            key={f.name}
            initial={{ opacity: 0, x: -10 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ delay: 0.1 + i * 0.07, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            style={{ display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <div style={{ position: 'relative' }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: T.friend,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: "'Fraunces', Georgia, serif",
                  fontSize: 14,
                  fontWeight: 600,
                  color: T.ink,
                }}
              >
                {f.name[0]}
              </div>
              {f.free && (
                <Motion.div
                  animate={{ scale: [1, 1.2, 1] }}
                  transition={{ repeat: Infinity, duration: 2, delay: i * 0.3 }}
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    right: 0,
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: T.marigold,
                    border: '2px solid #fff',
                  }}
                />
              )}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 14, fontWeight: 500, color: T.ink, lineHeight: 1.2 }}>
                {f.name}
              </div>
              <div style={{ fontFamily: "'Jost', sans-serif", fontSize: 12, color: T.ink60 }}>
                {f.free ? 'Free until 15:00' : 'In class'}
              </div>
            </div>
            {f.free && (
              <div
                style={{
                  background: T.marigoldLt,
                  borderRadius: 99,
                  padding: '3px 10px',
                  fontFamily: "'Jost', sans-serif",
                  fontSize: 12,
                  color: T.marigoldDk,
                  fontWeight: 600,
                }}
              >
                Free
              </div>
            )}
          </Motion.div>
        ))}
      </div>
    </Motion.div>
  );
}

function FeaturesSection() {
  const headRef = useRef(null);
  const headInView = useInView(headRef, { once: true, margin: '-40px' });

  return (
    <section style={{ background: T.cream, padding: '100px 24px 120px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <Motion.div
          ref={headRef}
          initial={{ opacity: 0, y: 24 }}
          animate={headInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          style={{ marginBottom: 64, textAlign: 'center' }}
        >
          <div
            style={{
              display: 'inline-block',
              background: T.cobaltLt,
              borderRadius: 99,
              padding: '4px 14px',
              fontFamily: "'DM Mono', monospace",
              fontSize: 11,
              letterSpacing: 1.2,
              color: T.cobalt,
              textTransform: 'uppercase',
              marginBottom: 16,
            }}
          >
            What Timetify does
          </div>
          <h2
            style={{
              ...DISPLAY,
              fontSize: 'clamp(32px, 5vw, 52px)',
              color: T.ink,
              lineHeight: 1.1,
              margin: '0 0 16px',
            }}
          >
            Scheduling, without the chaos
          </h2>
          <p style={{ fontFamily: "'Jost', sans-serif", fontSize: 17, color: T.ink60, lineHeight: 1.55, maxWidth: 500, margin: '0 auto' }}>
            Timetify puts your schedule next to your friends&apos;, so you spend less time coordinating and more time actually hanging out.
          </p>
        </Motion.div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 16,
            marginBottom: 64,
          }}
        >
          {features.map((f, i) => (
            <FeatureCard key={f.title} feature={f} index={i} />
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 40,
            alignItems: 'center',
          }}
        >
          <div>
            <Motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            >
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: T.marigold,
                  marginBottom: 16,
                  boxShadow: '0 0 0 4px rgba(255,182,39,0.3)',
                }}
              />
              <h3
                style={{
                  ...DISPLAY,
                  fontSize: 'clamp(24px, 3.5vw, 36px)',
                  color: T.ink,
                  lineHeight: 1.15,
                  margin: '0 0 14px',
                }}
              >
                Know when your people are free
              </h3>
              <p style={{ fontFamily: "'Jost', sans-serif", fontSize: 15, color: T.ink60, lineHeight: 1.6, margin: 0 }}>
                A dot shows up when friends have a gap in their schedule.
                No more &ldquo;you free?&rdquo; texts. Just see it, and make plans.
              </p>
            </Motion.div>
          </div>
          <MiniScheduleDemo />
        </div>
      </div>
    </section>
  );
}

// ─── CTA ──────────────────────────────────────────────────────────────────────

function CtaSection() {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section
      style={{
        padding: '120px 24px',
        background: T.cobalt,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}
    >

      <Motion.div
        ref={ref}
        initial={{ opacity: 0, y: 24 }}
        animate={inView ? { opacity: 1, y: 0 } : {}}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        style={{ position: 'relative', zIndex: 1 }}
      >
        <h2
          style={{
            ...DISPLAY,
            fontSize: 'clamp(2rem, 5vw, 3.5rem)',
            color: T.sand,
            marginBottom: 20,
          }}
        >
          Ready to stop the thread?
        </h2>
        <p style={{ fontFamily: "'Jost', sans-serif", fontSize: '1.1rem', color: 'rgba(244,239,228,0.85)', maxWidth: 480, margin: '0 auto 48px' }}>
          Join other students and actually make plans. No more &ldquo;what time?&rdquo; group chats.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'center' }}>
          <a href="/register" className="min-h-[52px] px-7 rounded-full bg-sand text-cobalt text-[15px] font-semibold inline-flex items-center hover:bg-white">
            Sign up free
          </a>
          <a href="/login" className="min-h-[52px] px-7 rounded-full border-2 border-sand/80 text-sand text-[15px] font-semibold inline-flex items-center hover:bg-white/10">
            Sign in
          </a>
        </div>
      </Motion.div>
    </section>
  );
}

// ─── SIGNATURE PANEL ─────────────────────────────────────────────────────────
// The first screen: cobalt, sand type, the line the brand is built on. Two
// weeks drawn as columns, with the hours they share in marigold + the lens.

function OverlapArt() {
  const col = (x, blocks) => blocks.map(([y, h, fill], i) => (
    <rect key={`${x}-${i}`} x={x} y={y} width={64} height={h} rx={14} fill={fill} />
  ));
  return (
    <svg viewBox="0 0 300 300" width="100%" height="100%" role="img" aria-label="Two timetables side by side, with the time both are free highlighted">
      <rect x="0" y="0" width="300" height="300" rx="36" fill="rgba(244,239,228,0.08)" />
      {col(40, [[34, 70, COURSE_COLORS[0].bg], [168, 56, COURSE_COLORS[3].bg], [236, 36, COURSE_COLORS[0].bg]])}
      {col(196, [[34, 44, T.friend], [90, 40, T.friend], [184, 88, T.friend]])}
      <rect x="28" y="116" width="244" height="42" rx="21" fill={T.marigold} />
      <g transform="translate(133 120) scale(2.4)"><path d="M7 1A8 8 0 0 1 7 13A8 8 0 0 1 7 1Z" fill={T.ink} /></g>
    </svg>
  );
}

function SignaturePanel() {
  return (
    <section className="bg-cobalt text-sand px-6 md:px-10 pt-14 pb-16 md:pt-20 md:pb-24 overflow-hidden">
      <div className="max-w-[1080px] mx-auto flex flex-wrap items-center gap-10 md:gap-16">
        <div className="flex-[1_1_420px] min-w-0 flex flex-col gap-6">
          <span className="font-mono text-xs tracking-[0.08em] uppercase text-sand/70">Free for students</span>
          <h1 className="t-display m-0 text-[48px] sm:text-[64px] md:text-[80px] leading-[0.95]">Where your weeks overlap.</h1>
          <p className="m-0 text-lg md:text-xl text-sand/85 max-w-[34rem] leading-relaxed">
            Timetify is a free class schedule app. Share your timetable with friends and
            see the times you&apos;re all actually free.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a href="/register" className="min-h-[52px] px-7 rounded-full bg-sand text-cobalt text-base font-semibold inline-flex items-center hover:bg-white">
              Sign up free
            </a>
            <a href="/login" className="min-h-[52px] px-7 rounded-full border-2 border-sand/80 text-sand text-base font-semibold inline-flex items-center hover:bg-white/10">
              Sign in
            </a>
          </div>
        </div>
        <div className="flex-[1_1_280px] max-w-[380px] aspect-square mx-auto">
          <OverlapArt />
        </div>
      </div>
    </section>
  );
}

// ─── LANDING ─────────────────────────────────────────────────────────────────

export default function Landing() {
  return (
    <div style={{ fontFamily: "'Jost', sans-serif", background: T.cream, color: T.ink }}>
      <SignaturePanel />
      <HeroSection />
      <FeaturesSection />
      <CtaSection />
    </div>
  );
}
