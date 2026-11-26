import { useEffect, useRef, useState, useCallback } from "react";
import jsQR from "jsqr";
import { authenticatedFetch } from "@/utils/api";
import { Icon, ProfileAvatar } from "@/components/shared/brand";
import Sheet from "@/components/shared/Sheet";
import { btnClass } from "@/components/shared/ui";

// Pull the invite code out of a scanned QR payload. QRs encode the full
// `<origin>/invite/<code>` link, but we also tolerate a bare path or raw code so
// a re-hosted link still resolves.
function extractInviteCode(text) {
  if (!text) return null;
  const m = String(text).match(/\/invite\/([^/?#\s]+)/);
  if (m) return decodeURIComponent(m[1]);
  return null;
}

// Dual-purpose QR sheet. mode="show" renders the current user's own invite QR;
// mode="scan" opens the rear camera, decodes a friend's QR, and sends them a
// friend request. Both reuse the /api/invite/* endpoints from the invite feature.
export default function QrModal({ mode, currentUser, onClose, onFriendAdded, sendFriendRequest }) {
  return (
    <Sheet title={mode === "show" ? "Your QR code" : "Scan a friend's code"} onClose={onClose} size="sm">
      {mode === "show" ? (
        <ShowQr currentUser={currentUser} />
      ) : (
        <ScanQr currentUser={currentUser} onClose={onClose} onFriendAdded={onFriendAdded} sendFriendRequest={sendFriendRequest} />
      )}
    </Sheet>
  );
}

function ShowQr({ currentUser }) {
  const [qrUrl, setQrUrl] = useState(null);

  useEffect(() => {
    let revoked = false;
    let url = null;
    (async () => {
      try {
        const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/invite/qr/`);
        if (res.ok) {
          const blob = await res.blob();
          url = URL.createObjectURL(blob);
          if (!revoked) setQrUrl(url);
        }
      } catch (err) { console.error("Failed to load QR", err); }
    })();
    return () => { revoked = true; if (url) URL.revokeObjectURL(url); };
  }, []);

  return (
    <div className="flex flex-col items-center gap-4 pt-2">
      <div className="w-56 h-56 rounded-3xl bg-white shadow-float flex items-center justify-center overflow-hidden">
        {qrUrl ? <img src={qrUrl} alt="Your invite QR code" className="w-full h-full object-contain" /> : <div className="w-full h-full bg-ink-8 animate-pulse" />}
      </div>
      <div className="text-center">
        <div className="t-display text-[28px] leading-none">{currentUser?.username}</div>
        <p className="m-0 mt-2 text-[15px] text-ink-60">A friend scans this to add you.</p>
      </div>
    </div>
  );
}

function ScanQr({ currentUser, onClose, onFriendAdded, sendFriendRequest }) {
  // "scanning" → decoding frames | "looking_up" → resolving the code
  // "found" → profile card | "self" | "notfound" | "requested" | "error"
  const [phase, setPhase] = useState("scanning");
  const [streamError, setStreamError] = useState(null);
  const [inviter, setInviter] = useState(null);
  const [adding, setAdding] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const rafRef = useRef(null);
  const streamRef = useRef(null);
  const phaseRef = useRef("scanning");
  phaseRef.current = phase;

  const stopCamera = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const resolveCode = useCallback(async (code) => {
    if (code === currentUser?.invite_code) {
      setPhase("self");
      return;
    }
    setPhase("looking_up");
    try {
      // Authenticated so the response's `status` reflects any existing
      // relationship (pending / already friends) between us and the scanned user.
      const res = await authenticatedFetch(`${import.meta.env.VITE_API_URL}/api/invite/${code}/`);
      if (res.ok) {
        const data = await res.json();
        setInviter(data.inviter);
        setPhase("found");
      } else {
        setPhase("notfound");
      }
    } catch {
      setPhase("notfound");
    }
  }, [currentUser?.invite_code]);

  // One decode loop, driven by rAF. It only inspects frames while the phase is
  // "scanning" (guarded via phaseRef), and stops itself the moment a valid
  // invite code is found — resolveCode then moves the phase off "scanning".
  const scanLoop = useCallback(() => {
    const step = () => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (phaseRef.current === "scanning" && v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
        const w = v.videoWidth, h = v.videoHeight;
        if (w && h) {
          c.width = w; c.height = h;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(v, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const result = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
          const code = result && extractInviteCode(result.data);
          if (code) { resolveCode(code); return; }
        }
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  }, [resolveCode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ms = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (cancelled) { ms.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = ms;
        if (videoRef.current) {
          videoRef.current.srcObject = ms;
          await videoRef.current.play().catch(() => {});
        }
        scanLoop();
      } catch (err) {
        setStreamError(err.message || "Camera unavailable");
      }
    })();
    return () => { cancelled = true; stopCamera(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-arm the loop after a dismissed miss (self / not-found).
  const rescan = () => {
    setInviter(null);
    setPhase("scanning");
    scanLoop();
  };

  // Send a friend request to the scanned user rather than friending them
  // outright — like the manual-username flow, they decide whether to accept.
  // (The /invite/accept auto-friend path is reserved for unregistered users
  // arriving via the invite link.)
  const addFriend = async () => {
    if (!inviter?.id) return;
    setAdding(true);
    try {
      const ok = await sendFriendRequest(inviter.id);
      if (ok) {
        stopCamera();
        setPhase("requested");
      } else {
        setPhase("error");
      }
    } catch {
      setPhase("error");
    } finally {
      setAdding(false);
    }
  };

  // ── Camera-error / result screens ─────────────────────────────────────────
  if (streamError) {
    return (
      <Centered>
        <p className="m-0 text-[15px] font-semibold text-center">Timetify can't use your camera</p>
        <p className="m-0 mt-1 text-[13px] text-ink-60 text-center">Allow camera access in your browser settings, then open this again.</p>
      </Centered>
    );
  }

  if (phase === "found" && inviter) {
    const subtitle = [inviter.major, inviter.university].filter(Boolean).join(" · ");
    return (
      <div className="flex flex-col items-center gap-4 pt-2">
        <ProfileAvatar profilePictureUrl={inviter.profile_picture_url} name={(inviter.username || "?")[0].toUpperCase()} size={88} />
        <div className="text-center">
          <div className="t-display text-[28px] leading-none">{inviter.username}</div>
          {subtitle && <p className="m-0 mt-1.5 text-[15px] text-ink-60">{subtitle}</p>}
          {inviter.grad_year && <p className="m-0 mt-0.5 text-[15px] text-ink-60">Class of {inviter.grad_year}</p>}
        </div>
        {inviter.status === 1 ? (
          <>
            <p className="m-0 text-[15px] text-ink-60">You're already friends.</p>
            <button type="button" onClick={onClose} className={btnClass("primary", "w-full")}>Done</button>
          </>
        ) : inviter.status === 0 ? (
          <>
            <p className="m-0 text-[15px] text-ink-60">There's already a friend request waiting.</p>
            <button type="button" onClick={onClose} className={btnClass("quiet", "w-full")}>Close</button>
          </>
        ) : (
          <div className="w-full flex gap-2.5">
            <button type="button" onClick={onClose} className={btnClass("outline")}>Cancel</button>
            <button type="button" onClick={addFriend} disabled={adding} className={btnClass("primary", "flex-1")}>
              {adding ? "Sending…" : "Send friend request"}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (phase === "requested" && inviter) {
    return (
      <Centered>
        <span className="w-14 h-14 rounded-full bg-cobalt-light text-cobalt inline-flex items-center justify-center mb-3"><Icon name="check" size={26} stroke={2.5} /></span>
        <p className="m-0 t-display text-[22px] text-center">Request sent to {inviter.username}</p>
        <p className="m-0 mt-1 text-[15px] text-ink-60 text-center">You'll be friends once they accept.</p>
        <button type="button" onClick={() => { onFriendAdded && onFriendAdded(); onClose(); }} className={btnClass("primary", "mt-5")}>Done</button>
      </Centered>
    );
  }

  if (phase === "self" || phase === "notfound" || phase === "error") {
    const msg =
      phase === "self" ? "That's your own QR code."
      : phase === "error" ? "Couldn't send the request. Try again."
      : "That isn't a Timetify invite code.";
    return (
      <Centered>
        <p className="m-0 text-[15px] text-center">{msg}</p>
        <button type="button" onClick={rescan} className={btnClass("primary", "mt-4")}>Scan again</button>
      </Centered>
    );
  }

  // ── Live viewfinder (scanning / looking_up) ───────────────────────────────
  return (
    <div className="flex flex-col items-center gap-3 pt-1">
      <div className="w-full aspect-square rounded-3xl relative overflow-hidden bg-ink">
        <video ref={videoRef} className="w-full h-full object-cover" playsInline muted autoPlay />
        <canvas ref={canvasRef} className="hidden" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
          <div className="w-2/3 h-2/3 rounded-3xl border-[3px] border-white/80" />
        </div>
        {phase === "looking_up" && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/50">
            <span className="text-[15px] font-semibold text-white">Reading…</span>
          </div>
        )}
      </div>
      <p className="m-0 text-[15px] text-ink-60">Point your camera at a friend's QR code.</p>
    </div>
  );
}

function Centered({ children }) {
  return <div className="flex flex-col items-center justify-center min-h-[240px] py-6">{children}</div>;
}
