import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { AuthLayout, AuthField, AuthSubmit, AuthLinkButton, FormAlert } from "./auth-ui";

export default function ResetPasswordConfirm() {
    const { uid, token } = useParams();

    // "checking" -> "valid" | "invalid", then "submitting"/"error" during submit, "done" on success.
    const [viewState, setViewState] = useState("checking");
    const [formData, setFormData] = useState({ new_password1: "", new_password2: "" });
    const [errors, setErrors] = useState({});

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const response = await fetch(`${import.meta.env.VITE_API_URL}/api/password-reset/confirm/${uid}/${token}/`);
                const data = await response.json();
                if (!cancelled) setViewState(data.valid ? "valid" : "invalid");
            } catch (err) {
                console.error("Reset link validation error:", err);
                if (!cancelled) setViewState("invalid");
            }
        })();
        return () => { cancelled = true; };
    }, [uid, token]);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setViewState("submitting");
        setErrors({});
        try {
            const response = await fetch(`${import.meta.env.VITE_API_URL}/api/password-reset/confirm/${uid}/${token}/`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(formData),
            });
            const data = await response.json();
            if (response.ok) {
                setViewState("done");
            } else {
                setErrors(data);
                setViewState(data.detail ? "invalid" : "valid");
            }
        } catch (err) {
            console.error("Password reset confirm error:", err);
            setErrors({ non_field_errors: ["An unexpected error occurred."] });
            setViewState("valid");
        }
    };

    if (viewState === "checking") {
        return <AuthLayout title="Choose a new password." intro="Checking your reset link…" />;
    }

    if (viewState === "invalid") {
        return (
            <AuthLayout
                title="Link expired."
                intro="This reset link has already been used or has expired. Request a new one to continue."
            >
                <AuthLinkButton to="/reset-password">Request a new link</AuthLinkButton>
            </AuthLayout>
        );
    }

    if (viewState === "done") {
        return (
            <AuthLayout title="All set." intro="Your password has been reset. Sign in with your new password.">
                <AuthLinkButton to="/login">Sign in</AuthLinkButton>
            </AuthLayout>
        );
    }

    return (
        <AuthLayout title="Choose a new password.">
            <form className="flex flex-col gap-[22px]" onSubmit={handleSubmit}>
                <AuthField
                    id="rp-new1"
                    label="New password"
                    type="password"
                    name="new_password1"
                    value={formData.new_password1}
                    onChange={handleChange}
                    error={errors.new_password1}
                    autoComplete="new-password"
                    required
                />
                <AuthField
                    id="rp-new2"
                    label="Confirm new password"
                    type="password"
                    name="new_password2"
                    value={formData.new_password2}
                    onChange={handleChange}
                    error={errors.new_password2}
                    autoComplete="new-password"
                    required
                />

                <FormAlert>{errors.non_field_errors?.[0] ?? errors.detail}</FormAlert>

                <AuthSubmit busy={viewState === "submitting"} busyLabel="Saving…">
                    Set new password
                </AuthSubmit>
            </form>
        </AuthLayout>
    );
}
