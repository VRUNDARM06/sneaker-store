"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    setLoading(false);

    if (error) {
      setError(error.message);
      return;
    }

    router.push("/shop");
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
          <h1 className="text-4xl">Log in</h1>
          <p className="mt-2 text-ink/70">
            Welcome back. Pick up where you left off.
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

            <div>
              <label className="mb-1 block font-bold">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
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
            </div>

            <div className="text-right">
              <Link
                href="/forgot-password"
                className="text-sm font-bold underline hover:text-signal"
              >
                Forgot your password?
              </Link>
            </div>
            {error && (
              <p className="text-sm font-bold text-[#b3261e]">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-50"
            >
              {loading ? "Logging in..." : "Log in"}
            </button>
          </form>

          <p className="mt-6 text-sm">
            New here?{" "}
            <Link
              href="/register"
              className="font-bold underline hover:text-signal"
            >
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
