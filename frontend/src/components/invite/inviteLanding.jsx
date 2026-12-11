import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { authenticatedFetch } from "../../utils/api";
import Register from "@/components/register/register";
import { AppMark } from "@/components/shared/brand";
import { AuthLayout, AuthLinkButton } from "@/components/login/auth-ui";

// Landing page for a personal invite link (/invite/<code>). A logged-out visitor
// gets the normal sign-up flow with an "@user invited you" banner (and is
// auto-friended on register, server-side). A logged-in visitor is friended with
// the inviter immediately and bounced to the feed.
export default function InviteLanding({ currentUser, registerUser, registrationErrors = {} }) {
    const { code } = useParams();
    const navigate = useNavigate();
    const [inviter, setInviter] = useState(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    // For the logged-in accept path: "connecting" | "done" | "error".
    const [acceptState, setAcceptState] = useState(null);

    useEffect(() => {
        let cancelled = false;
        const run = async () => {
            try {
                const res = await fetch(`${import.meta.env.VITE_API_URL}/api/invite/${code}/`);
                if (cancelled) return;
                if (!res.ok) {
                    setNotFound(true);
                    return;
                }
                const data = await res.json();
                setInviter(data.inviter);

                // Already signed in → connect the two accounts now, then move on.
                if (currentUser) {
                    if (data.inviter?.id === currentUser.id) {
                        setAcceptState("done"); // own link — nothing to do
                        return;
                    }
                    setAcceptState("connecting");
                    const ares = await authenticatedFetch(
                        `${import.meta.env.VITE_API_URL}/api/invite/${code}/accept/`,
                        { method: "POST" },
                    );
                    if (cancelled) return;
                    setAcceptState(ares.ok ? "done" : "error");
                }
            } catch {
                if (!cancelled) setNotFound(true);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        run();
        return () => { cancelled = true; };
    }, [code, currentUser]);

    // ── Logged-out visitor: the sign-up flow, carrying the invite through ──────
    if (!currentUser) {
        if (loading) return <AuthLayout title="You’re invited." intro="Loading your invite…" />;
        if (notFound) return <InviteNotFound signedOut />;
        return (
            <Register
                registerUser={registerUser}
                errors={registrationErrors}
                inviteInfo={{ code, inviter }}
            />
        );
    }

    // ── Logged-in visitor: friend + confirm ───────────────────────────────────
    if (loading || acceptState === "connecting") return <Shell title="Connecting you…" />;
    if (notFound) return <InviteNotFound />;

    const isOwn = inviter?.id === currentUser.id;
    if (acceptState === "error") {
        return (
            <Shell title="Couldn’t connect.">
                <p className="m-0 text-base text-ink-60">Something went wrong adding this friend. Try the link again in a bit.</p>
            </Shell>
        );
    }
    return (
        <Shell
            eyebrow={isOwn ? "That’s you" : "You’re connected"}
            title={isOwn ? "This is your invite link." : `You and @${inviter?.username} are now friends.`}
        >
            <p className="m-0 text-base text-ink-60">
                {isOwn
                    ? "Share it with friends so they land straight in your circle."
                    : "Their timetable and snaps will show up in your feed."}
            </p>
            <button
                type="button"
                onClick={() => navigate("/feed")}
                className="self-center min-h-[46px] px-5 rounded-full bg-cobalt text-white text-[15px] font-semibold hover:bg-cobalt-dark transition-colors"
            >
                Go to feed
            </button>
        </Shell>
    );
}

// Signed-in states sit inside the app shell, so a centred card is enough.
function Shell({ eyebrow, title, children }) {
    return (
        <div className="min-h-[60vh] flex items-center justify-center py-12 px-4">
            <div className="max-w-md w-full bg-paper p-10 rounded-[22px] border border-ink-15 text-center flex flex-col items-center gap-4">
                <AppMark size={56} />
                {eyebrow && <p className="m-0 font-mono text-xs uppercase tracking-[0.08em] text-ink-60">{eyebrow}</p>}
                <h1 className="t-display m-0 text-[32px] leading-[1.05]">{title}</h1>
                {children}
            </div>
        </div>
    );
}

function InviteNotFound({ signedOut = false }) {
    const body = "This invite link is invalid or has expired.";
    if (signedOut) {
        return (
            <AuthLayout title="Invite not found." intro={body}>
                <AuthLinkButton to="/register">Create an account</AuthLinkButton>
            </AuthLayout>
        );
    }
    return (
        <Shell title="Invite not found.">
            <p className="m-0 text-base text-ink-60">{body}</p>
            <Link to="/feed" className="font-semibold text-cobalt hover:text-ink">Go to feed</Link>
        </Shell>
    );
}
