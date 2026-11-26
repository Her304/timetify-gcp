// Shared brand atoms — single source of truth for the timetify visual system
// ("Overprint", see DESIGN.md). Tokens live in ./tokens.js; Tailwind users
// should prefer the matching utility classes (cobalt, friend, marigold, exam,
// due, ink, cream, paper, sand).

import { useState } from 'react';

import { T, FF, DISPLAY, COURSE_COLORS } from './tokens';

// Back-compat: most call sites import T and FF from here. New code imports
// tokens (DISPLAY, COURSE_COLORS, courseColor, EVENT_COLORS, eventColor)
// from './tokens'.
export { T, FF };

// Marker — shape says what it is, colour says which one. Used where space is
// tight (Day week strip, Month grid, legends). kind: class | event | exam |
// deadline | invite.
export function Marker({ kind = 'class', color, size = 10, style = {}, label }) {
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  const base = { display: 'inline-block', flexShrink: 0, ...style };
  if (kind === 'exam') {
    return <span {...a11y} style={{ ...base, width: size * 1.15, height: size, background: color || T.exam, clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }}/>;
  }
  if (kind === 'deadline') {
    const d = size * 0.78;
    return <span {...a11y} style={{ ...base, width: d, height: d, margin: (size - d) / 2, background: color || T.due, transform: 'rotate(45deg)' }}/>;
  }
  if (kind === 'invite') {
    return <span {...a11y} style={{ ...base, width: size, height: size, boxSizing: 'border-box', borderRadius: 999, border: `${Math.max(2, size * 0.18)}px solid ${color || T.marigold}` }}/>;
  }
  if (kind === 'event') {
    return <span {...a11y} style={{ ...base, width: size, height: size, borderRadius: size * 0.2, background: color || T.cobalt }}/>;
  }
  return <span {...a11y} style={{ ...base, width: size, height: size, borderRadius: 999, background: color || COURSE_COLORS[0].bg, boxShadow: 'inset 0 0 0 1.5px rgba(23, 22, 26, 0.2)' }}/>;
}

// Lens — the half-moon that marks anything shared. Always paired with marigold.
export function Lens({ size = 14, color = T.ink, style = {} }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden="true" style={{ flexShrink: 0, ...style }}>
      <path d="M7 1A8 8 0 0 1 7 13A8 8 0 0 1 7 1Z" fill={color}/>
    </svg>
  );
}

// Avatar — coloured disc with initials in Fraunces. Friends default to coral
// with ink text; pass bg={T.cobalt} fg={T.sand} for the signed-in user.
export function Avatar({ name = 'mm', bg = T.friend, fg = T.ink, size = 36, ring, style = {} }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: 999, background: bg, color: fg,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      ...DISPLAY, fontSize: size * 0.45,
      lineHeight: 1, flexShrink: 0,
      boxShadow: ring ? `0 0 0 2.5px ${ring}, 0 0 0 4.5px ${T.cream}` : 'none',
      ...style,
    }}>{name}</div>
  );
}

// ProfileAvatar — renders profilePictureUrl if present, else falls back to Avatar initials.
// Falls back to initials on load failure too (e.g. file missing on disk/bucket behind a stale DB reference).
export function ProfileAvatar({ profilePictureUrl, name = 'mm', bg = T.friend, fg = T.ink, size = 36, ring, style = {} }) {
  // Remember which URL failed, so a new picture gets a fresh try.
  const [failedUrl, setFailedUrl] = useState(null);
  const failed = failedUrl === profilePictureUrl;

  if (profilePictureUrl && !failed) {
    return (
      <img
        src={profilePictureUrl}
        alt=""
        onError={() => setFailedUrl(profilePictureUrl)}
        style={{
          width: size, height: size, borderRadius: 999,
          objectFit: 'cover', objectPosition: 'top',
          flexShrink: 0, display: 'block',
          boxShadow: ring ? `0 0 0 2.5px ${ring}, 0 0 0 4.5px ${T.cream}` : 'none',
          ...style,
        }}
      />
    );
  }
  return <Avatar name={name} bg={bg} fg={fg} size={size} ring={ring} style={style} />;
}

// Sticker blob — wavy organic shape. Old-brand decoration still used by the
// landing page; remove once it no longer is.
export function Blob({ color = T.marigold, size = 120, seed = 0, style = {} }) {
  const paths = [
    'M40 0 Q90 5 95 50 T55 95 Q5 90 5 50 T40 0',
    'M50 2 Q95 12 90 55 T48 96 Q4 88 8 48 T50 2',
    'M45 0 Q92 8 96 48 T58 97 Q8 92 3 52 T45 0',
    'M48 1 Q94 14 93 52 T50 98 Q6 86 6 46 T48 1',
  ];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} style={style}>
      <path d={paths[seed % paths.length]} fill={color}/>
    </svg>
  );
}

// Hand-drawn underline squiggle
export function Squiggle({ color = T.cobalt, w = 120, h = 14, strokeWidth = 3, style = {} }) {
  return (
    <svg viewBox="0 0 120 14" width={w} height={h} style={{ display: 'block', ...style }}>
      <path d="M2 9 Q15 2 28 8 T54 8 T80 8 T118 6"
            stroke={color} strokeWidth={strokeWidth} fill="none"
            strokeLinecap="round"/>
    </svg>
  );
}

// Star sticker
export function Star({ color = T.marigold, size = 22, style = {} }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={style}>
      <path d="M12 1 C12 7 12 7 23 12 C12 17 12 17 12 23 C12 17 12 17 1 12 C12 7 12 7 12 1Z"
            fill={color}/>
    </svg>
  );
}

// Chunky pill button
export function PillBtn({ children, bg = T.cobalt, fg = '#fff', size = 'md', style = {}, onClick, type = 'button', disabled = false }) {
  const pad = size === 'sm' ? '6px 14px' : size === 'lg' ? '0 22px' : '0 20px';
  const fs  = size === 'sm' ? 13 : size === 'lg' ? 17 : 15;
  const minH = size === 'sm' ? 32 : size === 'lg' ? 56 : 46;
  return (
    <button type={type} onClick={onClick} disabled={disabled} style={{
      padding: pad, minHeight: minH, borderRadius: 999, background: bg, color: fg,
      fontFamily: FF.sans, fontWeight: 600, fontSize: fs, border: 'none',
      cursor: disabled ? 'not-allowed' : 'pointer', lineHeight: 1.1,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
      opacity: disabled ? 0.5 : 1,
      ...style,
    }}>{children}</button>
  );
}

// Mono caps-on label
export function MonoLabel({ children, color = T.ink60, fs = 12, ls = '0.08em', style = {} }) {
  return (
    <span style={{
      fontFamily: FF.mono, fontSize: fs, color, letterSpacing: ls,
      textTransform: 'uppercase', fontWeight: 500, ...style,
    }}>{children}</span>
  );
}

// Tag / chip
export function Chip({ children, active = false, color = T.ink, bg = '#fff', dot, onClick, style = {} }) {
  return (
    <button type="button" onClick={onClick} style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: '6px 12px', borderRadius: 999,
      background: active ? T.ink : bg,
      color: active ? T.cream : color,
      fontFamily: FF.sans, fontSize: 14, fontWeight: 500,
      border: active ? `1px solid ${T.ink}` : `1px solid ${T.ink15}`, whiteSpace: 'nowrap', cursor: onClick ? 'pointer' : 'default',
      ...style,
    }}>
      {dot && <span style={{ width: 7, height: 7, borderRadius: 999, background: dot }}/>}
      {children}
    </button>
  );
}

// iOS-style toggle. Cobalt when on, line when off. Sliding white knob.
export function Toggle({ checked = false, onChange, disabled = false, size = 'md', ariaLabel }) {
  const w = size === 'sm' ? 36 : 44;
  const h = size === 'sm' ? 20 : 24;
  const knob = h - 4;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => !disabled && onChange?.(!checked)}
      style={{
        width: w,
        height: h,
        borderRadius: 9999,
        background: checked ? T.cobalt : T.ink15,
        position: 'relative',
        transition: 'background 0.18s ease',
        opacity: disabled ? 0.5 : 1,
        cursor: disabled ? 'not-allowed' : 'pointer',
        flexShrink: 0,
      }}
    >
      <span
        style={{
          display: 'block',
          width: knob,
          height: knob,
          borderRadius: 9999,
          background: '#fff',
          boxShadow: '0 1px 2px rgba(0,0,0,.15)',
          position: 'absolute',
          top: 2,
          left: checked ? w - knob - 2 : 2,
          transition: 'left 0.18s ease',
        }}
      />
    </button>
  );
}

// Single-stroke lucide-ish icon set
export const Icon = ({ name, size = 20, color = 'currentColor', stroke = 1.8, style = {} }) => {
  const p = {
    x:        'M6 6l12 12M18 6L6 18',
    chevL:    'M15 6l-6 6 6 6',
    chevR:    'M9 6l6 6-6 6',
    chevD:    'M6 9l6 6 6-6',
    chevU:    'M6 15l6-6 6 6',
    plus:     'M12 5v14M5 12h14',
    search:   'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
    heart:    'M12 21s-7-4.5-9.5-9.5C1 7.5 4.5 4 8 5.5 10 6.4 12 8 12 8s2-1.6 4-2.5C19.5 4 23 7.5 21.5 11.5 19 16.5 12 21 12 21z',
    msg:      'M21 12a8 8 0 01-12 7l-5 1 1-4a8 8 0 1116-4z',
    share:    'M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v14',
    bolt:     'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
    cam:      'M3 8h4l2-3h6l2 3h4v11H3zM12 17a4 4 0 100-8 4 4 0 000 8z',
    flash:    'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
    flip:     'M4 9V6a2 2 0 012-2h4M20 15v3a2 2 0 01-2 2h-4M16 4l4 5h-4M8 20l-4-5h4',
    settings: 'M12 8a4 4 0 100 8 4 4 0 000-8zM19.4 13a8 8 0 000-2l2-1.6-2-3.4-2.4 1a8 8 0 00-1.7-1L14.6 3h-4l-.7 3a8 8 0 00-1.7 1l-2.4-1-2 3.4L5.6 11a8 8 0 000 2L3.6 14.6l2 3.4 2.4-1a8 8 0 001.7 1l.7 3h4l.7-3a8 8 0 001.7-1l2.4 1 2-3.4z',
    calendar: 'M3 7h18v13a1 1 0 01-1 1H4a1 1 0 01-1-1zM3 7V5a1 1 0 011-1h16a1 1 0 011 1v2M8 2v4M16 2v4',
    clock:    'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    filter:   'M3 5h18M6 12h12M10 19h4',
    sort:     'M3 6h13M3 12h9M3 18h5M17 9l4-4 4 4M21 5v14',
    user:     'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
    bell:     'M6 8a6 6 0 0112 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4',
    lock:     'M5 11h14v10H5zM8 11V7a4 4 0 018 0v4',
    info:     'M12 22a10 10 0 100-20 10 10 0 000 20zM12 11v6M12 7h.01',
    up:       'M12 19V5M5 12l7-7 7 7',
    file:     'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6',
    check:    'M5 13l4 4L19 7',
    edit:     'M12 20h9M4 20l4-1 11-11-3-3L5 16z',
    play:     'M6 4l14 8-14 8z',
    home:     'M3 12l9-9 9 9M5 10v10a1 1 0 001 1h4v-7h4v7h4a1 1 0 001-1V10',
    logout:   'M15 16l4-4-4-4M19 12H9M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5',
    trash:    'M4 7h16M10 11v6M14 11v6M5 7l1 13a1 1 0 001 1h10a1 1 0 001-1l1-13M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3',
    flag:     'M4 22V4M4 4h12l-2 4 2 4H4',
    dots:     'M6 12h.01M12 12h.01M18 12h.01',
    block:    'M12 22a10 10 0 100-20 10 10 0 000 20zM4.93 4.93l14.14 14.14',
  }[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={name === 'play' ? color : 'none'}
         stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
      <path d={p}/>
    </svg>
  );
};

// AppMark — the compact app icon (cobalt tile, paper line, coral and marigold).
// Static SVGs in public/brand/. variant: cobalt (default) | paper | dark.
const APP_ICON_SRC = {
  cobalt: '/brand/icon.svg',
  paper: '/brand/icon-paper.svg',
  dark: '/brand/icon-dark.svg',
};

export function AppMark({ size = 64, variant = 'cobalt', shadow = false, style = {} }) {
  return (
    <img
      src={APP_ICON_SRC[variant] || APP_ICON_SRC.cobalt}
      alt=""
      width={size}
      height={size}
      style={{
        width: size, height: size, display: 'block', flexShrink: 0,
        borderRadius: size * (15 / 64),
        boxShadow: [
          variant === 'paper' ? `0 0 0 1px ${T.ink15}` : null,
          shadow ? `0 ${size * 0.06}px ${size * 0.18}px rgba(30, 72, 184, .3)` : null,
        ].filter(Boolean).join(', ') || 'none',
        ...style,
      }}
    />
  );
}

// LogoMark — the full mark (no tile). reversed=true for use on cobalt.
export function LogoMark({ size = 34, reversed = false, style = {} }) {
  return (
    <img
      src={reversed ? '/brand/mark-reversed.svg' : '/brand/mark.svg'}
      alt=""
      width={size}
      height={size}
      style={{ width: size, height: size, display: 'block', flexShrink: 0, ...style }}
    />
  );
}

// Wordmark — lowercase "timetify" in Jost SemiBold. withMark adds the logo
// mark in front (the header lockup: 34px mark, 23px word).
export function Wordmark({ size = 23, color = T.ink, withMark = false, style = {} }) {
  const word = (
    <span style={{ fontFamily: FF.sans, fontWeight: 600, fontSize: size, lineHeight: 1, color }}>
      timetify
    </span>
  );
  if (!withMark) return <span style={{ display: 'inline-block', lineHeight: 1, ...style }}>{word}</span>;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.43, color, ...style }}>
      <LogoMark size={size * 1.48} reversed={color === T.sand || color === '#fff' || color === '#FFFFFF'} />
      {word}
    </span>
  );
}
