"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordProblems } from "@/lib/password";
import PasswordRules from "@/components/PasswordRules";
import DeleteAccount from "@/components/DeleteAccount";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";
const panelClass = "border-2 border-gray-600 p-6";

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [memberSince, setMemberSince] = useState("");
  const [orderCount, setOrderCount] = useState(0);

  // Name form
  const [fullName, setFullName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameMessage, setNameMessage] = useState("");
  const [nameError, setNameError] = useState("");

  // Password form
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const savedName = user.user_metadata?.full_name ?? "";
      setEmail(user.email ?? "");
      setFullName(savedName);
      setDisplayName(savedName);
      setMemberSince(
        new Date(user.created_at).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
      );

      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id);

      setOrderCount(count ?? 0);
      setLoading(false);
    }
    load();
  }, [router]);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setNameMessage("");
    setNameError("");

    const trimmed = fullName.trim();
    if (!trimmed) {
      setNameError("Please enter your name.");
      return;
    }

    setSavingName(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      data: { full_name: trimmed },
    });
    setSavingName(false);

    if (error) {
      setNameError(error.message);
      return;
    }

    setFullName(trimmed);
    setDisplayName(trimmed);
    setNameMessage("Name updated.");
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMessage("");
    setPasswordError("");

    if (passwordProblems(newPassword).length > 0) {
      setPasswordError("Your password must meet all the requirements below.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("The two passwords do not match.");
      return;
    }

    setSavingPassword(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    setSavingPassword(false);

    if (error) {
      setPasswordError(error.message);
      return;
    }

    setNewPassword("");
    setConfirmPassword("");
    setPasswordMessage(
      "Password changed. Use the new one next time you log in.",
    );
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-2xl p-8">
        <p className="text-gray-400">Loading your profile...</p>
      </main>
    );
  }

  const cardName = displayName || email.split("@")[0];
  const initial = cardName.charAt(0).toUpperCase();

  return (
    <main className="mx-auto max-w-2xl space-y-8 px-6 py-10">
      <h1 className="text-4xl">My Profile</h1>

      {/* Member card */}
      <section className="rise border-2 border-ink bg-paper text-ink shadow-hard">
        <div aria-hidden="true">
          <div className="h-2 bg-signal" />
          <div className="h-2 bg-ink" />
          <div className="h-2 bg-gold" />
        </div>
        <div className="flex items-center gap-5 p-6">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center border-2 border-ink bg-gold font-display text-4xl">
            {initial}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-2xl">{cardName}</p>
            <p className="truncate text-ink/70">{email}</p>
            <p className="mt-1 text-sm text-ink/70">
              Member since {memberSince}
            </p>
          </div>
        </div>
      </section>

      {/* Activity */}
      <section className={panelClass}>
        <h2 className="mb-4 text-2xl">Your activity</h2>
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-5xl text-gold">{orderCount}</p>
            <p className="text-gray-300">
              {orderCount === 1 ? "order placed" : "orders placed"}
            </p>
          </div>
          <Link
            href="/orders"
            className="border-2 border-paper px-4 py-2 font-bold hover:bg-paper hover:text-ink"
          >
            View my orders
          </Link>
        </div>
      </section>

      {/* Account details */}
      <section className={panelClass}>
        <h2 className="mb-4 text-2xl">Account details</h2>

        <form onSubmit={saveName} className="space-y-4">
          <div>
            <label className="mb-1 block font-bold">Email</label>
            <input
              value={email}
              disabled
              className={`${inputClass} cursor-not-allowed opacity-60`}
            />
          </div>

          <div>
            <label className="mb-1 block font-bold">Full name</label>
            <input
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </div>

          {nameError && <p className="text-sm text-red-400">{nameError}</p>}
          {nameMessage && (
            <p className="text-sm text-green-400">{nameMessage}</p>
          )}

          <button
            type="submit"
            disabled={savingName}
            className="bg-gold px-5 py-2 font-bold text-ink shadow-hard disabled:opacity-50"
          >
            {savingName ? "Saving..." : "Save name"}
          </button>
        </form>
      </section>

      {/* Change password */}
      <section className={panelClass}>
        <h2 className="mb-4 text-2xl">Change password</h2>

        <form onSubmit={changePassword} className="space-y-4">
          <div>
            <label className="mb-1 block font-bold">New password</label>
            <div className="relative">
              <input
                type={showPasswords ? "text" : "password"}
                maxLength={72}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={`${inputClass} pr-16`}
              />
              <button
                type="button"
                onClick={() => setShowPasswords(!showPasswords)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-ink/70 hover:text-ink"
              >
                {showPasswords ? "Hide" : "Show"}
              </button>
            </div>
            <PasswordRules password={newPassword} />
          </div>

          <div>
            <label className="mb-1 block font-bold">Confirm new password</label>
            <input
              type={showPasswords ? "text" : "password"}
              maxLength={72}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
            />
          </div>

          {passwordError && (
            <p className="text-sm text-red-400">{passwordError}</p>
          )}
          {passwordMessage && (
            <p className="text-sm text-green-400">{passwordMessage}</p>
          )}

          <button
            type="submit"
            disabled={savingPassword}
            className="bg-gold px-5 py-2 font-bold text-ink shadow-hard disabled:opacity-50"
          >
            {savingPassword ? "Changing..." : "Change password"}
          </button>
        </form>
      </section>

      <button
        onClick={handleLogout}
        className="border-2 border-signal px-5 py-2 font-bold text-signal hover:bg-signal hover:text-paper"
      >
        Log out
      </button>

      <DeleteAccount />
    </main>
  );
}
