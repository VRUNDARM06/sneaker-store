"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordProblems } from "@/lib/password";
import PasswordRules from "@/components/PasswordRules";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");

    if (passwordProblems(password).length > 0) {
      setError("Your password must meet all the requirements below.");
      return;
    }

    setLoading(true);
    const supabase = createClient();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: name.trim() } },
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (!data.session) {
      setMessage("Account created. Check your email to confirm, then log in.");
      return;
    }

    router.push("/welcome");
    router.refresh();
  }

  return (
    <main className="mx-auto max-w-md px-6 py-12">
      <div className="rise border-2 border-ink bg-paper text-ink shadow-hard">
        {/* Track-jacket stripes */}
        <div aria-hidden="true">
          <div className="h-2 bg-signal" />
          <div className="h-2 bg-ink" />
          <div className="h-2 bg-gold" />
        </div>

        <div className="p-6 sm:p-8">
          <h1 className="text-4xl">Join the team</h1>
          <p className="mt-2 text-ink/70">
            Create an account and get 10% off your first order.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label className="mb-1 block font-bold">Full name</label>
              <input
                type="text"
                required
                maxLength={100}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>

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

            <div>
              <label className="mb-1 block font-bold">Password</label>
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

            {error && (
              <p className="text-sm font-bold text-[#b3261e]">{error}</p>
            )}
            {message && (
              <p className="text-sm font-bold text-[#1b6e3c]">{message}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-50"
            >
              {loading ? "Creating account..." : "Register"}
            </button>
          </form>

          <p className="mt-6 text-sm">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-bold underline hover:text-signal"
            >
              Log in
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
