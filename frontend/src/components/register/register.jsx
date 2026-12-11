import { useState, useEffect } from "react";
import { Icon, ProfileAvatar } from "@/components/shared/brand";
import { AuthLayout, AuthField, AuthSubmit, AuthFootnote, FormAlert, TextLink } from "@/components/login/auth-ui";

const PROFILE_PIC_MAX_BYTES = 5 * 1024 * 1024;

// Downscale to ≤1024px on the long edge and re-encode as JPEG @ 0.7 — mirrors the
// profile-edit pipeline so phone-camera uploads don't ship 4 MB of raw selfie.
async function compressProfileImage(file, { maxDim = 1024, quality = 0.7 } = {}) {
    const url = URL.createObjectURL(file);
    try {
        const img = await new Promise((resolve, reject) => {
            const im = new Image();
            im.onload = () => resolve(im);
            im.onerror = () => reject(new Error("decode failed"));
            im.src = url;
        });
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
        if (!blob) return file;
        const base = (file.name || "profile").replace(/\.[^.]+$/, "");
        return new File([blob], `${base}.jpg`, { type: "image/jpeg" });
    } finally {
        URL.revokeObjectURL(url);
    }
}

// Server errors on any of these belong to step 1, so we bounce back to it if the
// final submit fails on one of them (e.g. username already taken).
const STEP1_FIELDS = [
    "username", "email", "password", "password2",
    "university", "major", "grad_year", "accepted_terms", "non_field_errors",
];

export default function Register({ registerUser, errors = {}, inviteInfo = null }) {
    const [step, setStep] = useState(1);
    const [formData, setFormData] = useState({
        username: "",
        email: "",
        password: "",
        password2: "",
        university: "",
        major: "",
        grad_year: "",
        accepted_terms: false,
        marketing_opt_in: false,
    });
    const [profilePic, setProfilePic] = useState(null);
    const [profilePreview, setProfilePreview] = useState(null);
    // Client-side gate messages for step 1 (required fields / consent) before we
    // ever hit the network. Cleared as the user fixes each field.
    const [localErrors, setLocalErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);
    const [checking, setChecking] = useState(false);
    // Server errors the user has since edited away; hidden until the next submit
    // produces a fresh `errors` object (reset below), so a corrected field lets
    // the user click through again.
    const [dismissedServer, setDismissedServer] = useState({});

    const passwordsMatch = formData.password === formData.password2;

    // If the server rejects the final submit on a step-1 field, surface it by
    // returning the user to step 1.
    useEffect(() => {
        if (step === 2 && STEP1_FIELDS.some((f) => errors[f])) setStep(1);
    }, [errors, step]);

    // A fresh server response supersedes any prior dismissals.
    useEffect(() => { setDismissedServer({}); }, [errors]);

    const handleChange = (e) => {
        const { name, type, value, checked } = e.target;
        setFormData({ ...formData, [name]: type === "checkbox" ? checked : value });
        if (localErrors[name]) setLocalErrors((prev) => ({ ...prev, [name]: undefined }));
        if (errors[name]) setDismissedServer((prev) => ({ ...prev, [name]: true }));
    };

    const handlePicChange = async (e) => {
        const raw = e.target.files?.[0];
        if (!raw) return;
        if (raw.size > PROFILE_PIC_MAX_BYTES) {
            setLocalErrors((prev) => ({ ...prev, profile_picture: ["Images must be 5 MB or smaller."] }));
            e.target.value = "";
            return;
        }
        setLocalErrors((prev) => ({ ...prev, profile_picture: undefined }));
        let file = raw;
        try {
            file = await compressProfileImage(raw);
        } catch (err) {
            console.warn("profile pic compression failed; uploading original", err);
        }
        setProfilePic(file);
        const reader = new FileReader();
        reader.onload = (evt) => setProfilePreview(evt.target.result);
        reader.readAsDataURL(file);
    };

    const removePic = () => {
        setProfilePic(null);
        setProfilePreview(null);
    };

    // Validate everything in step 1 before advancing so users don't discover a
    // missing field only after picking a photo.
    const validateStepOne = () => {
        const next = {};
        const required = {
            username: "Username", email: "Email", password: "Password",
            password2: "Confirm password", university: "University", major: "Major", grad_year: "Grad year",
        };
        for (const [field, label] of Object.entries(required)) {
            if (!String(formData[field]).trim()) next[field] = [`${label} is required.`];
        }
        if (formData.password && formData.password2 && !passwordsMatch) {
            next.password2 = ["Passwords don’t match."];
        }
        if (!formData.accepted_terms) {
            next.accepted_terms = ["Please accept the terms to continue."];
        }
        setLocalErrors(next);
        return Object.keys(next).length === 0;
    };

    const goToStep2 = async (e) => {
        e.preventDefault();
        if (!validateStepOne()) return;
        // Catch already-registered username / email here, on the first page's
        // "next", instead of only after the photo step. Duplicate errors live in
        // localErrors, so editing a field clears them and a re-click re-checks.
        setChecking(true);
        try {
            const res = await fetch(`${import.meta.env.VITE_API_URL}/api/register/check/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username: formData.username.trim(), email: formData.email.trim() }),
            });
            if (res.ok) {
                const taken = await res.json();
                if (taken && Object.keys(taken).length > 0) {
                    setLocalErrors((prev) => ({ ...prev, ...taken }));
                    return;
                }
            }
            // A failed check (network / 5xx) must not block sign-up — the final
            // submit still enforces uniqueness server-side.
        } catch (err) {
            console.warn("availability check failed; proceeding to step 2", err);
        } finally {
            setChecking(false);
        }
        setStep(2);
    };

    const submit = async () => {
        setSubmitting(true);
        const body = new FormData();
        body.append("username", formData.username);
        body.append("email", formData.email);
        body.append("password", formData.password);
        body.append("password2", formData.password2);
        body.append("university", formData.university);
        body.append("major", formData.major);
        body.append("grad_year", formData.grad_year);
        body.append("accepted_terms", formData.accepted_terms ? "true" : "false");
        body.append("marketing_opt_in", formData.marketing_opt_in ? "true" : "false");
        if (inviteInfo?.code) body.append("invite_code", inviteInfo.code);
        if (profilePic) body.append("profile_picture", profilePic);
        try {
            await registerUser(body);
        } finally {
            setSubmitting(false);
        }
    };

    // Merge server errors with local gate messages for display. A server error the
    // user has edited away is suppressed until the next submit.
    const errorFor = (field) => localErrors[field] || (!dismissedServer[field] && errors[field]) || undefined;

    const field = (name, label, props = {}) => (
        <AuthField
            id={`su-${name}`}
            name={name}
            label={label}
            value={formData[name]}
            onChange={handleChange}
            error={errorFor(name)}
            {...props}
        />
    );

    const legalLink = "font-semibold text-cobalt hover:text-ink underline underline-offset-2 transition-colors";
    const formError = errors.non_field_errors?.[0];

    const inviteBanner = inviteInfo?.inviter && (
        <div className="flex items-center gap-3 p-3 rounded-2xl bg-white border border-ink-15">
            <ProfileAvatar
                profilePictureUrl={inviteInfo.inviter.profile_picture_url}
                name={inviteInfo.inviter.username?.charAt(0).toUpperCase()}
                size={40}
            />
            <p className="m-0 text-[15px] text-ink leading-snug">
                <span className="font-semibold">@{inviteInfo.inviter.username}</span> invited you to Timetify.{" "}
                <span className="text-ink-60">Create an account and you’ll be friends right away.</span>
            </p>
        </div>
    );

    if (step === 2) {
        return (
            <AuthLayout
                eyebrow="Step 2 of 2"
                title="Add a face."
                intro="Friends spot you faster with a photo. You can change it any time."
            >
                {inviteBanner}
                <div className="flex items-center gap-5">
                    <div className="relative shrink-0">
                        {profilePreview ? (
                            <img src={profilePreview} alt="Your new profile photo" className="w-28 h-28 rounded-full object-cover" />
                        ) : (
                            <div className="w-28 h-28 rounded-full bg-white border-2 border-dashed border-ink-15 flex items-center justify-center text-ink-40">
                                <Icon name="user" size={44} />
                            </div>
                        )}
                        {profilePreview && (
                            <button
                                type="button"
                                onClick={removePic}
                                aria-label="Remove photo"
                                className="absolute -top-1 -right-1 w-11 h-11 rounded-full bg-white shadow-float flex items-center justify-center text-ink hover:text-exam transition-colors"
                            >
                                <Icon name="x" size={18} />
                            </button>
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5 min-w-0">
                        <label className="cursor-pointer self-start inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border border-ink-15 bg-white text-[15px] font-semibold text-ink hover:border-cobalt transition-colors focus-within:ring-2 focus-within:ring-cobalt/30">
                            <Icon name="up" size={18} />
                            {profilePreview ? "Choose another" : "Choose a photo"}
                            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePicChange} className="sr-only" />
                        </label>
                        <p className="m-0 text-[13px] text-ink-60">JPG, PNG or WebP, up to 5 MB.</p>
                        {errorFor("profile_picture") && (
                            <p className="m-0 text-[13px] font-medium text-exam-dark">
                                {[].concat(errorFor("profile_picture"))[0]}
                            </p>
                        )}
                    </div>
                </div>

                <FormAlert>{formError}</FormAlert>

                <AuthSubmit type="button" onClick={submit} busy={submitting} busyLabel="Creating account…">
                    Create account
                </AuthSubmit>
                <div className="flex items-center justify-between text-[15px]">
                    <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1 min-h-[44px] font-semibold text-ink-60 hover:text-ink transition-colors">
                        <Icon name="chevL" size={18} /> Back
                    </button>
                    {!profilePic && (
                        <button type="button" onClick={submit} disabled={submitting} className="min-h-[44px] font-semibold text-ink-60 hover:text-ink transition-colors">
                            Skip for now
                        </button>
                    )}
                </div>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout
            eyebrow="Step 1 of 2"
            title="Your week, shared."
            intro="One syllabus is all it takes to start."
        >
            {inviteBanner}
            <form className="flex flex-col gap-[18px]" onSubmit={goToStep2}>
                {field("username", "Username", { type: "text", autoComplete: "username", hint: "Friends find you by this name." })}
                {field("email", "Email", { type: "email", autoComplete: "email" })}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-[18px]">
                    {field("password", "Password", { type: "password", autoComplete: "new-password" })}
                    {field("password2", "Confirm password", { type: "password", autoComplete: "new-password" })}
                </div>
                {field("university", "University", { type: "text", autoComplete: "organization" })}
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px] gap-[18px]">
                    {field("major", "Major", { type: "text" })}
                    {field("grad_year", "Grad year", { type: "text", inputMode: "numeric", placeholder: "2027" })}
                </div>

                <div className="flex flex-col gap-3 pt-1">
                    <Checkbox
                        name="accepted_terms"
                        checked={formData.accepted_terms}
                        onChange={handleChange}
                        invalid={!!errorFor("accepted_terms")}
                    >
                        I agree to Timetify&apos;s{" "}
                        <a href="/terms" target="_blank" rel="noopener noreferrer" className={legalLink}>Terms of Service</a>,{" "}
                        <a href="/privacy" target="_blank" rel="noopener noreferrer" className={legalLink}>Privacy Policy</a>, and{" "}
                        <a href="/community" target="_blank" rel="noopener noreferrer" className={legalLink}>Community Guidelines</a>.
                    </Checkbox>
                    {errorFor("accepted_terms") && (
                        <p className="m-0 ml-8 -mt-1 text-[13px] font-medium text-exam-dark">
                            {[].concat(errorFor("accepted_terms"))[0]}
                        </p>
                    )}
                    <Checkbox
                        name="marketing_opt_in"
                        checked={formData.marketing_opt_in}
                        onChange={handleChange}
                    >
                        Keep me posted with product updates, blog picks, and the occasional promo.
                        <span className="text-ink-60"> You can unsubscribe anytime.</span>
                    </Checkbox>
                </div>

                <FormAlert>{formError}</FormAlert>

                <AuthSubmit busy={checking} busyLabel="Checking…">
                    Continue
                </AuthSubmit>

                <AuthFootnote>
                    Already have an account? <TextLink to="/login">Sign in</TextLink>
                </AuthFootnote>
            </form>
        </AuthLayout>
    );
}

function Checkbox({ name, checked, onChange, invalid = false, children }) {
    return (
        <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
                type="checkbox"
                name={name}
                checked={checked}
                onChange={onChange}
                aria-invalid={invalid || undefined}
                className={`w-[22px] h-[22px] m-0 mt-px shrink-0 accent-cobalt ${invalid ? "outline outline-2 outline-exam rounded" : ""}`}
            />
            <span className="text-[15px] leading-[1.4] text-ink">{children}</span>
        </label>
    );
}
