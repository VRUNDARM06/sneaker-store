"use client";

import { useCallback, useEffect, useState } from "react";
import type { PincodeLookup } from "@/lib/pincode";

export type PincodeState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: PincodeLookup }
  | { status: "not_found"; message: string }
  | { status: "error"; message: string };

type ClientResult =
  | { kind: "ok"; data: PincodeLookup }
  | { kind: "not_found"; message: string }
  | { kind: "error"; message: string };

const CLIENT_TIMEOUT_MS = 10000;

// Found PIN codes are remembered while the page stays open
const clientCache = new Map<string, PincodeLookup>();

// Requests that are running right now. Asking for the same PIN code again
// while one is running joins the running request instead of starting another.
const inFlight = new Map<string, Promise<ClientResult>>();

async function requestLookup(pin: string): Promise<ClientResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch(`/api/pincode/${pin}`, {
      signal: controller.signal,
    });

    if (res.status === 404 || res.status === 400) {
      return {
        kind: "not_found",
        message:
          "We couldn't find this PIN code. Please check it and try again.",
      };
    }

    if (!res.ok) {
      return {
        kind: "error",
        message:
          "The PIN code service is not available right now. Please enter your city and state yourself.",
      };
    }

    const data = (await res.json()) as PincodeLookup;
    if (!data || !Array.isArray(data.offices) || data.offices.length === 0) {
      return {
        kind: "error",
        message:
          "We could not read the PIN code details. Please enter your city and state yourself.",
      };
    }

    clientCache.set(pin, data);
    return { kind: "ok", data };
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    return {
      kind: "error",
      message: timedOut
        ? "Checking your PIN code is taking too long. Try again, or enter your city and state yourself."
        : "We couldn't reach the PIN code service. Check your connection and try again, or enter your city and state yourself.",
    };
  } finally {
    clearTimeout(timer);
  }
}

function getLookup(pin: string): Promise<ClientResult> {
  const running = inFlight.get(pin);
  if (running) return running;

  const promise = requestLookup(pin).finally(() => {
    inFlight.delete(pin);
  });
  inFlight.set(pin, promise);
  return promise;
}

/**
 * Looks up a 6-digit PIN code as soon as it is complete.
 * `enabled` switches the lookup off (for example when a saved address is used).
 */
export function usePincodeLookup(pincode: string, enabled: boolean) {
  const [state, setState] = useState<PincodeState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !/^[1-9][0-9]{5}$/.test(pincode)) {
      setState(
        enabled && /^[0-9]{6}$/.test(pincode)
          ? {
              status: "not_found",
              message: "A PIN code cannot start with 0. Please check it.",
            }
          : { status: "idle" },
      );
      return;
    }

    const cached = clientCache.get(pincode);
    if (cached) {
      setState({ status: "success", data: cached });
      return;
    }

    let cancelled = false;
    setState({ status: "loading" });

    getLookup(pincode).then((result) => {
      if (cancelled) return;
      if (result.kind === "ok") {
        setState({ status: "success", data: result.data });
      } else if (result.kind === "not_found") {
        setState({ status: "not_found", message: result.message });
      } else {
        setState({ status: "error", message: result.message });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [pincode, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { state, retry };
}
