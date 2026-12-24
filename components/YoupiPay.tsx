"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  gatewayConfig,
  isGatewayConfigured,
  openYoupiPayment,
} from "@/lib/youpiClient";

type Props = {
  orderId: string;
  amountRupees: number;
  /** Open the payment window as soon as the page is ready */
  autoOpen?: boolean;
  /** Called when the payment window closes, so the page can look at the order again */
  onFinished?: () => void;
};

export default function YoupiPay({
  orderId,
  amountRupees,
  autoOpen = false,
  onFinished,
}: Props) {
  const [state, setState] = useState<"idle" | "opening" | "open" | "error">(
    "idle",
  );
  const [message, setMessage] = useState("");
  const startedRef = useRef(false);
  const configured = isGatewayConfigured();

  const open = useCallback(async () => {
    setState("opening");
    setMessage("");
    try {
      await openYoupiPayment({
        orderId,
        amountRupees,
        description: `Order #${orderId.slice(0, 8).toUpperCase()}`,
        onDone: () => {
          setState("idle");
          onFinished?.();
        },
        onClose: () => {
          setState("idle");
          onFinished?.();
        },
      });
      setState("open");
    } catch {
      setState("error");
      setMessage(
        `The payment window could not be opened. Check that the payment gateway is running at ${gatewayConfig().url} and try again.`,
      );
    }
  }, [orderId, amountRupees, onFinished]);

  // Open once when the page asks for it
  useEffect(() => {
    if (autoOpen && configured && !startedRef.current) {
      startedRef.current = true;
      open();
    }
  }, [autoOpen, configured, open]);

  if (!configured) {
    return (
      <p className="border-2 border-dashed border-gold p-3 text-sm">
        The payment gateway is not set up yet. Add NEXT_PUBLIC_YOUPI_URL and
        NEXT_PUBLIC_YOUPI_KEY to the store&apos;s settings file.
      </p>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={open}
        disabled={state === "opening" || state === "open"}
        className="bg-gold px-6 py-3 font-bold text-ink shadow-hard disabled:opacity-60"
      >
        {state === "opening"
          ? "Opening..."
          : `Pay ₹${amountRupees.toLocaleString("en-IN")} with UPI`}
      </button>
      {message && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-300">
          {message}
        </p>
      )}
    </div>
  );
}
