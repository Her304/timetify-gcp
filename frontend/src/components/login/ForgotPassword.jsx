import { useState } from "react";
import { AuthLayout, AuthField, AuthSubmit, AuthFootnote, FormAlert, TextLink } from "./auth-ui";

export default function ForgotPassword() {

    const [viewState, setViewState] = useState("initial");
    const [email, setEmail] = useState("");
    const [errors, setErrors] = useState({});

    const handleSubmit = async (e) => {
        e.preventDefault();
        setViewState("submitting");
        setErrors({});
        try {
            const response = await fetch(`${import.meta.env.VITE_API_URL}/api/password-reset/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email }),
            });
            if (response.ok) {
                setViewState("sent");
            } else {
                const data = await response.json();
                setErrors(data);
                setViewState("error");
            }
        } catch (err) {
            console.error("Password reset request error:", err);
            setErrors({ non_field_errors: ["An unexpected error occurred."] });
            setViewState("error");
        }
    };

    if (viewState === "sent") {
        return (
            <AuthLayout title="Check your inbox.">
                <p className="m-0 text-lg leading-normal text-ink-60">
                    If an account exists for <span className="font-semibold text-ink">{email}</span>, a reset link is on its way.
                </p>
                <AuthFootnote><TextLink to="/login">Back to sign in</TextLink></AuthFootnote>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout title="Reset your password." intro="Enter your email and we’ll send you a link to set a new one.">
            <form className="flex flex-col gap-[22px]" onSubmit={handleSubmit}>
                <AuthField
                    id="fp-email"
                    label="Email"
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={errors.email}
                    autoComplete="email"
                    required
                />

                <FormAlert>{errors.non_field_errors?.[0]}</FormAlert>

                <AuthSubmit busy={viewState === "submitting"} busyLabel="Sending…">
                    Send reset link
                </AuthSubmit>

                <AuthFootnote>
                    Remember it? <TextLink to="/login">Back to sign in</TextLink>
                </AuthFootnote>
            </form>
        </AuthLayout>
    );
}
