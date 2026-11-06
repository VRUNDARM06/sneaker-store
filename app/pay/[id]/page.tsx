"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

function PayDetails() {
  const params = useParams<{ id: string }>();
  const [amount, setAmount] = useState<number | null>(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("get_payment_session", {
        p_id: params.id,
      });

      if (error || !data || data.length === 0) {
        setStatus("notfound");
        return;
      }

      setAmount(data[0].amount);
      setStatus(data[0].status);
    }
    load();
  }, [params.id]);

  async function confirmPayment() {
    setBusy(true);
    setError("");

    const supabase = createClient();
    const { data, error } = await supabase.rpc("confirm_payment_session", {
      p_id: params.id,
    });

    setBusy(false);

    if (error) {
      setError(error.message);
      return;
    }

    if (!data) {
      setError("This payment link has expired or was already used.");
      return;
    }

    setStatus("paid");
  }

  if (status === "loading") {
    return <p className="text-center text-gray-500">Loading...</p>;
  }

  if (status === "notfound") {
    return <p className="text-center text-red-500">Payment link not found.</p>;
  }

  if (status === "paid" || status === "used") {
    return (
      <div className="text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-2 text-2xl font-bold">Payment done</h1>
        <p className="mt-2 text-gray-400">
          You can go back to your computer. Your order will be placed there.
        </p>
      </div>
    );
  }

  return (
    <div className="text-center">
      <p className="text-sm uppercase tracking-wide text-gray-400">
        Test Pay · Sneaker Store
      </p>
      <h1 className="mt-2 text-4xl font-bold">
        ₹{(amount ?? 0).toLocaleString("en-IN")}
      </h1>
      <p className="mt-2 text-sm text-gray-400">
        This is a fake payment. No real money is used.
      </p>

      {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

      <button
        onClick={confirmPayment}
        disabled={busy}
        className="mt-6 w-full rounded-lg bg-white py-3 font-semibold text-black disabled:opacity-50"
      >
        {busy ? "Confirming..." : "Confirm payment"}
      </button>
    </div>
  );
}

export default function PayPage() {
  return (
    <main className="mx-auto max-w-sm p-8">
      <Suspense
        fallback={<p className="text-center text-gray-500">Loading...</p>}
      >
        <PayDetails />
      </Suspense>
    </main>
  );
}
