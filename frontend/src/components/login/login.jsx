import { useState } from "react";
import 'flowbite';
import { AuthLayout, AuthField, AuthSubmit, AuthFootnote, FormAlert, TextLink } from "./auth-ui";

export default function Login({ loginUser, errors = {} }) {

    const [viewState, setViewState] = useState("initial");

    const [formData, setFormData] = useState({
        username: "",
        password: "",
    });

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setViewState("confirming");
        try {
            await loginUser(formData);
            setViewState("success");
        } catch {
            setViewState("error");
        }
    };

    const formError = errors.non_field_errors?.[0] ?? errors.detail;

    return (
        <AuthLayout title="Welcome back." intro="Your week is where you left it.">
            <form className="flex flex-col gap-[22px]" onSubmit={handleSubmit}>
                <AuthField
                    id="si-username"
                    label="Username"
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={formData.username}
                    onChange={handleChange}
                    error={errors.username}
                    required
                />
                <AuthField
                    id="si-password"
                    label="Password"
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    value={formData.password}
                    onChange={handleChange}
                    error={errors.password}
                    required
                />
                <div className="-mt-2 text-[15px]">
                    <TextLink to="/reset-password">Forgot your password?</TextLink>
                </div>

                <FormAlert>{formError}</FormAlert>

                <AuthSubmit busy={viewState === "confirming"} busyLabel="Signing in…">
                    Sign in
                </AuthSubmit>

                <AuthFootnote>
                    New to Timetify? <TextLink to="/register">Create an account</TextLink>
                </AuthFootnote>
            </form>
        </AuthLayout>
    );
}
