"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// The page a phone opens when it scans the test QR code from the checkout.
// This is a TEST payment: confirming here moves no money.

type Status = "loading" | "notfound" | "pending" | "paid" | "used";

function PayDetails() {
  const params = useParams<{ id: string }>();
  const [amount, setAmount] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>("loading");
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
      setStatus(data[0].status === "pending" ? "pending" : data[0].status);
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
    return (
      <div role="status" aria-label="Loading" className="space-y-4">
        <div className="mx-auto h-8 w-1/2 animate-pulse bg-ink/20" />
        <div className="h-14 animate-pulse bg-ink/20" />
      </div>
    );
  }

  if (status === "notfound") {
    return (
      <div className="text-center">
        <h1 className="text-3xl">Link not found</h1>
        <p className="mt-3 text-ink/70">
          This payment link does not exist, or test payments are turned off. Go
          back to the checkout on your computer and create a new QR code.
        </p>
      </div>
    );
  }

  if (status === "paid" || status === "used") {
    return (
      <div className="text-center">
        <p className="text-5xl" aria-hidden="true">
          ✅
        </p>
        <h1 className="mt-2 text-3xl">Payment done</h1>
        <p className="mt-3 text-ink/70">
          You can go back to your computer. Your order will be placed there.
        </p>
      </div>
    );
  }

  return (
    <div className="text-center">
      <p className="text-sm font-bold uppercase tracking-wide text-ink/70">
        Test pay, Sneaker Store
      </p>
      <h1 className="mt-2 text-5xl">
        ₹{(amount ?? 0).toLocaleString("en-IN")}
      </h1>
      <p className="mt-3 border-2 border-dashed border-ink bg-gold/30 p-2 text-sm">
        This is a fake payment. No real money is used.
      </p>

      {error && (
        <p className="mt-4 text-sm font-bold text-[#b3261e]">{error}</p>
      )}

      <button
        onClick={confirmPayment}
        disabled={busy}
        className="mt-6 w-full bg-ink py-4 text-lg font-bold text-paper shadow-hard disabled:opacity-50"
      >
        {busy ? "Confirming..." : "Confirm payment"}
      </button>
    </div>
  );
}

export default function PayPage() {
  return (
    <main className="mx-auto max-w-sm px-4 py-10">
      <div className="rise border-2 border-ink bg-paper text-ink shadow-hard">
        <div aria-hidden="true">
          <div className="h-2 bg-signal" />
          <div className="h-2 bg-ink" />
          <div className="h-2 bg-gold" />
        </div>
        <div className="p-6">
          <Suspense
            fallback={<p className="text-center text-ink/70">Loading...</p>}
          >
            <PayDetails />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
