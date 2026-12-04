
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import axios from "axios";
import { toast } from "sonner";

import { setPassword } from "./authService";

import "./SetPasswordPage.css";

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail)) {
      return detail
        .map((item: { msg?: string }) => item.msg)
        .filter(Boolean)
        .join(", ");
    }

    if (!error.response) {
      return "Unable to connect to the server. Please try again.";
    }
  }

  return "Unable to set your password. Please try again.";
}

function SetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = searchParams.get("token");

  const [password, setPasswordValue] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    if (!token) {
      toast.error("Invalid invitation link. Please request a new invitation.");
      return;
    }

    if (password.length < 8) {
      toast.error("Password must contain at least 8 characters.");
      return;
    }

    if (password.length > 128) {
      toast.error("Password cannot exceed 128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }

    try {
      setSubmitting(true);

      await setPassword(token, password);

      toast.success("Password created successfully. You can now log in.");

      navigate("/login", { replace: true });
    } catch (error: unknown) {
      console.error("Set password failed:", error);

      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <div className="set-password-page">
        <div className="set-password-card">
          <h1>Invalid Invitation</h1>

          <p>
            This invitation link is invalid or incomplete.
            Please contact your administrator and request a new invitation.
          </p>

          <Link to="/login" className="set-password-link">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="set-password-page">
      <div className="set-password-card">
        <h1>Set Your Password</h1>

        <p className="set-password-description">
          Welcome to GatherBuy! Create a password to activate your account.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="set-password-form-group">
            <label htmlFor="new-password">
              New Password
            </label>

            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) =>
                setPasswordValue(event.target.value)
              }
              placeholder="Enter your new password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </div>

          <div className="set-password-form-group">
            <label htmlFor="confirm-password">
              Confirm Password
            </label>

            <input
              id="confirm-password"
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(event) =>
                setConfirmPassword(event.target.value)
              }
              placeholder="Confirm your new password"
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </div>

          <label className="show-password-option">
            <input
              type="checkbox"
              checked={showPassword}
              onChange={(event) =>
                setShowPassword(event.target.checked)
              }
            />
            Show password
          </label>

          <p className="password-requirement">
            Password must contain at least 8 characters.
          </p>

          <button
            type="submit"
            className="set-password-submit"
            disabled={submitting}
          >
            {submitting ? "Setting Password..." : "Set Password"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default SetPasswordPage;
