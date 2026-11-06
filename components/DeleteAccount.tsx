"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function DeleteAccount() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    setError("");
    setDeleting(true);

    const supabase = createClient();
    const { error } = await supabase.rpc("delete_my_account");

    if (error) {
      setDeleting(false);
      setError(error.message);
      return;
    }

    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <section className="border-2 border-signal p-6">
      <h2 className="mb-2 text-2xl">Delete account</h2>
      <p className="text-gray-300">
        This permanently deletes your account, cart and saved addresses. Past
        orders are kept for our records without your name and address. This
        cannot be undone.
      </p>

      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="mt-4 border-2 border-signal px-5 py-2 font-bold text-signal hover:bg-signal hover:text-paper"
        >
          Delete my account
        </button>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="block font-bold">
            Type DELETE to confirm
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="mt-1 w-full border-2 border-ink bg-[#ffffff] px-3 py-2 font-normal text-ink"
            />
          </label>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex flex-wrap gap-3">
            <button
              onClick={handleDelete}
              disabled={confirmText !== "DELETE" || deleting}
              className="bg-signal px-5 py-2 font-bold text-paper disabled:opacity-40"
            >
              {deleting ? "Deleting..." : "Yes, delete everything"}
            </button>
            <button
              onClick={() => {
                setOpen(false);
                setConfirmText("");
                setError("");
              }}
              disabled={deleting}
              className="border-2 border-paper px-5 py-2 font-bold hover:bg-paper hover:text-ink"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
