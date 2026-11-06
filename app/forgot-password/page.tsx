"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    setSent(true);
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
          <h1 className="text-4xl">Forgot password</h1>

          {sent ? (
            <div className="mt-4 space-y-4">
              <p className="font-bold text-[#1b6e3c]">Check your email.</p>
              <p className="text-ink/70">
                If an account exists for {email}, we sent a link to choose a new
                password. Open the link in this same browser. Check your spam
                folder if you do not see it.
              </p>
            </div>
          ) : (
            <>
              <p className="mt-2 text-ink/70">
                Enter your email and we will send you a link to choose a new
                password.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                <div>
                  <label className="mb-1 block font-bold">Email</label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                {error && (
                  <p className="text-sm font-bold text-[#b3261e]">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-50"
                >
                  {loading ? "Sending..." : "Send reset link"}
                </button>
              </form>
            </>
          )}

          <p className="mt-6 text-sm">
            <Link
              href="/login"
              className="font-bold underline hover:text-signal"
            >
              Back to log in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
