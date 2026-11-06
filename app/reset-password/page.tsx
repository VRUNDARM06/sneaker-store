"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { passwordProblems } from "@/lib/password";
import PasswordRules from "@/components/PasswordRules";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";

export default function ResetPasswordPage() {
  const [status, setStatus] = useState<"checking" | "ready" | "invalid">(
    "checking",
  );
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  // The reset link signs the person in for a moment so they can set a new password
  useEffect(() => {
    const supabase = createClient();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setStatus("ready");
      }
    });

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setStatus("ready");
    });

    const timer = setTimeout(() => {
      setStatus((current) => (current === "checking" ? "invalid" : current));
    }, 4000);

    return () => {
      listener.subscription.unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (passwordProblems(password).length > 0) {
      setError("Your password must meet all the requirements below.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (error) {
      setError(error.message);
      return;
    }

    setDone(true);
  }

  return (
    <main className="mx-auto max-w-md px-6 py-12">
      <div className="rise border-2 border-ink bg-paper text-ink shadow-hard">
        <div aria-hidden="true">
          <div className="h-2 bg-signal" />
          <div className="h-2 bg-ink" />
          <div className="h-2 bg-gold" />
        </div>

        <div className="p-6 sm:p-8">
          <h1 className="text-4xl">New password</h1>

          {status === "checking" && (
            <p className="mt-4 text-ink/70">Checking your link...</p>
          )}

          {status === "invalid" && (
            <div className="mt-4 space-y-4">
              <p className="font-bold text-[#b3261e]">
                This link is not valid or has expired.
              </p>
              <Link
                href="/forgot-password"
                className="inline-block bg-ink px-5 py-2 font-bold text-paper shadow-hard"
              >
                Get a new link
              </Link>
            </div>
          )}

          {status === "ready" && done && (
            <div className="mt-4 space-y-4">
              <p className="font-bold text-[#1b6e3c]">
                Your password has been changed.
              </p>
              <Link
                href="/shop"
                className="inline-block bg-ink px-5 py-2 font-bold text-paper shadow-hard"
              >
                Go to the shop
              </Link>
            </div>
          )}

          {status === "ready" && !done && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label className="mb-1 block font-bold">New password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    maxLength={72}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} pr-16`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-ink/70 hover:text-ink"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
                <PasswordRules password={password} onPaper />
              </div>

              <div>
                <label className="mb-1 block font-bold">
                  Confirm new password
                </label>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  maxLength={72}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  className={inputClass}
                />
              </div>

              {error && (
                <p className="text-sm font-bold text-[#b3261e]">{error}</p>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save new password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
