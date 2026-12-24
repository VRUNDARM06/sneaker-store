"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import {
  PAY_LATER_DAYS,
  formatDueDate,
  payLaterDueDate,
} from "@/lib/orderStatus";
import { isGatewayConfigured } from "@/lib/youpiClient";

export type Method =
  | "upi"
  | "card"
  | "netbanking"
  | "wallet"
  | "qr"
  | "paylater"
  | "cod";

// Unpaid UPI orders are held this long (the database uses the same 15 minutes)
const HOLD_MINUTES = 15;

// Test values for the fake payments
export const DECLINED_CARD = "4000000000000002";
export const FAILING_BANK = "Test Bank (always fails)";
const BANKS = [
  "State Bank of India",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Kotak Mahindra Bank",
  FAILING_BANK,
];
const WALLETS = [
  "Paytm Wallet",
  "PhonePe Wallet",
  "Amazon Pay",
  "Mobikwik",
  "Freecharge",
];

const PROCESSING_MS = 1200;
const QR_POLL_MS = 2000;

const TEST_METHODS: Method[] = [
  "card",
  "netbanking",
  "wallet",
  "qr",
  "paylater",
];

const LABELS: Record<Method, string> = {
  upi: "UPI",
  card: "Card",
  netbanking: "Net Banking",
  wallet: "Wallet",
  qr: "QR Code",
  paylater: "Pay Later",
  cod: "Cash on Delivery",
};

/** UPI needs the payment gateway. Without it, UPI is not offered, so nobody pays into a dead end. */
export function methodsFor(
  fakeEnabled: boolean,
  upiAvailable = true,
): Method[] {
  const methods: Method[] = fakeEnabled
    ? ["upi", "card", "netbanking", "wallet", "qr", "paylater", "cod"]
    : ["upi", "cod"];
  return upiAvailable ? methods : methods.filter((m) => m !== "upi");
}

// ---- Card checks ----

function passesLuhn(digits: string): boolean {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return sum % 10 === 0;
}

export function cardError(
  number: string,
  expiry: string,
  cvv: string,
  name: string,
  now = new Date(),
): string {
  const digits = number.replace(/\s/g, "");
  if (!/^\d{13,19}$/.test(digits) || !passesLuhn(digits))
    return "Enter a valid card number.";

  const match = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry);
  if (!match) return "Enter the expiry date as MM/YY.";
  const expiresAt = new Date(2000 + Number(match[2]), Number(match[1]), 1); // the first day after the expiry month
  if (expiresAt <= now) return "This card has expired.";

  if (!/^\d{3,4}$/.test(cvv)) return "Enter the 3 digit security code (CVV).";
  if (name.trim().length < 2) return "Enter the name on the card.";
  return "";
}

export function formatCardNumber(value: string): string {
  return value
    .replace(/\D/g, "")
    .slice(0, 19)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export function formatExpiry(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  return digits.length > 2
    ? `${digits.slice(0, 2)}/${digits.slice(2)}`
    : digits;
}

// ---- Styles ----

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";
const noticeClass =
  "border-2 border-dashed border-ink bg-gold/30 p-3 text-sm text-ink";
const smallButton =
  "border-2 border-ink bg-[#ffffff] px-3 py-2 text-sm font-bold text-ink hover:bg-gold disabled:opacity-50";

type QrState = {
  status: "idle" | "creating" | "waiting" | "done" | "error";
  sessionId: string;
  message: string;
};

type Props = {
  /** The amount to pay, in rupees */
  total: number;
  /** Test payments (card, net banking, wallet, QR, Pay Later) are on in the database */
  fakeEnabled: boolean;
  /** The order is being placed */
  paying: boolean;
  /** Why the order could not be placed */
  error: string;
  onClose: () => void;
  /** Places the order. For a QR payment the paid session is passed too. */
  onPlace: (method: Method, sessionId?: string) => void;
};

export default function PaymentPopup({
  total,
  fakeEnabled,
  paying,
  error,
  onClose,
  onPlace,
}: Props) {
  const upiAvailable = isGatewayConfigured();
  const [method, setMethod] = useState<Method>(
    () => methodsFor(fakeEnabled, upiAvailable)[0],
  );
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [cardName, setCardName] = useState("");
  const [bank, setBank] = useState(BANKS[0]);
  const [wallet, setWallet] = useState(WALLETS[0]);
  const [localError, setLocalError] = useState("");
  const [processing, setProcessing] = useState(false);
  const [qr, setQr] = useState<QrState>({
    status: "idle",
    sessionId: "",
    message: "",
  });
  const placedQrRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const busy = paying || processing;
  const totalText = `₹${total.toLocaleString("en-IN")}`;
  const dueText = formatDueDate(payLaterDueDate(new Date().toISOString()));
  const isTestMethod = TEST_METHODS.includes(method);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  // ---- QR payment ----

  const createQr = useCallback(async () => {
    placedQrRef.current = false;
    setQr({ status: "creating", sessionId: "", message: "" });
    const { data, error } = await createClient().rpc("create_payment_session");
    if (error || !data) {
      setQr({
        status: "error",
        sessionId: "",
        message: error?.message ?? "Could not create the QR code.",
      });
      return;
    }
    setQr({ status: "waiting", sessionId: data as string, message: "" });
  }, []);

  // Make the QR code the first time that tab is opened
  useEffect(() => {
    if (method === "qr" && fakeEnabled && qr.status === "idle") createQr();
  }, [method, fakeEnabled, qr.status, createQr]);

  const finishQr = useCallback(
    (sessionId: string) => {
      if (placedQrRef.current) return;
      placedQrRef.current = true;
      setQr((current) => ({ ...current, status: "done" }));
      onPlace("qr", sessionId);
    },
    [onPlace],
  );

  // While the QR tab is open, look for the scan every 2 seconds
  useEffect(() => {
    if (method !== "qr" || qr.status !== "waiting") return;
    const timer = setInterval(async () => {
      const { data } = await createClient().rpc("get_payment_session", {
        p_id: qr.sessionId,
      });
      const row = Array.isArray(data) ? data[0] : null;
      if (row?.status === "paid") finishQr(qr.sessionId);
    }, QR_POLL_MS);
    return () => clearInterval(timer);
  }, [method, qr.status, qr.sessionId, finishQr]);

  async function simulateScan() {
    setLocalError("");
    const { data, error } = await createClient().rpc(
      "confirm_payment_session",
      { p_id: qr.sessionId },
    );
    if (error) {
      setLocalError(error.message);
    } else if (data === true) {
      finishQr(qr.sessionId);
    } else {
      setLocalError(
        "This QR code has expired or was already used. Create a new one.",
      );
    }
  }

  // ---- Choosing and paying ----

  function choose(next: Method) {
    setMethod(next);
    setLocalError("");
  }

  // A fake payment: wait a moment like a real one would, then succeed or fail
  function fakePayment(next: Method, problem: () => string) {
    setProcessing(true);
    timerRef.current = setTimeout(() => {
      setProcessing(false);
      const message = problem();
      if (message) setLocalError(message);
      else onPlace(next);
    }, PROCESSING_MS);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || method === "qr") return;
    setLocalError("");

    if (method === "card") {
      const message = cardError(cardNumber, expiry, cvv, cardName);
      if (message) {
        setLocalError(message);
        return;
      }
      const digits = cardNumber.replace(/\s/g, "");
      fakePayment("card", () =>
        digits === DECLINED_CARD
          ? "Your card was declined. (4000 0000 0000 0002 is the test card that is always declined.)"
          : "",
      );
      return;
    }
    if (method === "netbanking") {
      fakePayment("netbanking", () =>
        bank === FAILING_BANK
          ? "The payment failed at the bank. Please try another bank."
          : "",
      );
      return;
    }
    if (method === "wallet") {
      fakePayment("wallet", () => "");
      return;
    }

    onPlace(method); // UPI, Pay Later and Cash on Delivery
  }

  const buttonText = paying
    ? "Placing order..."
    : processing
      ? "Processing payment..."
      : method === "cod"
        ? `Place order · Pay ${totalText} on delivery`
        : method === "paylater"
          ? `Place order · Pay ${totalText} by ${dueText}`
          : method === "upi"
            ? `Continue to pay ${totalText}`
            : `Pay ${totalText}`;

  const shownError = localError || error;
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto bg-white p-6 text-black"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-2xl">Payment</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="text-3xl leading-none text-ink/60 hover:text-ink disabled:opacity-30"
          >
            ×
          </button>
        </div>

        {/* Payment method tabs */}
        <div className="flex flex-wrap gap-2">
          {methodsFor(fakeEnabled, upiAvailable).map((m) => (
            <button
              key={m}
              type="button"
              disabled={busy}
              onClick={() => choose(m)}
              className={`border-2 border-ink px-3 py-1 text-sm font-bold ${
                method === m
                  ? "bg-ink text-paper"
                  : "bg-[#ffffff] text-ink hover:bg-gold"
              }`}
            >
              {LABELS[m]}
            </button>
          ))}
        </div>

        {isTestMethod && (
          <p className={noticeClass}>
            <strong>Test payment.</strong> No real money is used.
          </p>
        )}

        {/* UPI */}
        {method === "upi" && (
          <div className="space-y-3">
            <p className={noticeClass}>
              Pay <strong>{totalText}</strong> with any UPI app, such as Google
              Pay, PhonePe or Paytm. We hold your order for {HOLD_MINUTES}{" "}
              minutes while you pay.
            </p>
            <p className="text-sm text-ink/70">
              Your order becomes <strong>paid</strong> once the store has
              confirmed the money in its bank account. That can take a while,
              and the order page shows where things stand.
            </p>
          </div>
        )}

        {/* Card */}
        {method === "card" && (
          <div className="space-y-3">
            <input
              className={inputClass}
              aria-label="Card number"
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="Card number"
              value={cardNumber}
              onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                className={inputClass}
                aria-label="Expiry date"
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="MM/YY"
                value={expiry}
                onChange={(e) => setExpiry(formatExpiry(e.target.value))}
              />
              <input
                className={inputClass}
                aria-label="Security code (CVV)"
                inputMode="numeric"
                autoComplete="cc-csc"
                placeholder="CVV"
                maxLength={4}
                type="password"
                value={cvv}
                onChange={(e) =>
                  setCvv(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
              />
            </div>
            <input
              className={inputClass}
              aria-label="Name on card"
              autoComplete="cc-name"
              placeholder="Name on card"
              value={cardName}
              onChange={(e) => setCardName(e.target.value)}
            />
            <p className="text-xs text-ink/60">
              Test card: 4111 1111 1111 1111 works. 4000 0000 0000 0002 is
              declined. Use any future expiry date and any CVV.
            </p>
          </div>
        )}

        {/* Net banking */}
        {method === "netbanking" && (
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Choose your bank
            </span>
            <select
              className={inputClass}
              value={bank}
              onChange={(e) => setBank(e.target.value)}
            >
              {BANKS.map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
        )}

        {/* Wallet */}
        {method === "wallet" && (
          <label className="block">
            <span className="mb-1 block text-sm font-bold">
              Choose your wallet
            </span>
            <select
              className={inputClass}
              value={wallet}
              onChange={(e) => setWallet(e.target.value)}
            >
              {WALLETS.map((w) => (
                <option key={w}>{w}</option>
              ))}
            </select>
          </label>
        )}

        {/* QR code */}
        {method === "qr" && (
          <div className="space-y-3 text-center">
            <p className={noticeClass}>
              Scan this QR code with your phone. When you confirm on the phone,
              the payment is successful.
            </p>

            {qr.status === "creating" && (
              <p role="status">Creating your QR code...</p>
            )}

            {qr.status === "error" && (
              <>
                <p className="text-sm font-bold text-[#b3261e]">{qr.message}</p>
                <button
                  type="button"
                  onClick={createQr}
                  className={smallButton}
                >
                  Try again
                </button>
              </>
            )}

            {(qr.status === "waiting" || qr.status === "done") && (
              <>
                <div
                  aria-label="Payment QR code"
                  className="mx-auto w-fit border-2 border-ink bg-[#ffffff] p-3"
                >
                  <QRCodeSVG
                    value={`${origin}/pay/${qr.sessionId}`}
                    size={176}
                  />
                </div>
                <p className="font-bold">Pay {totalText}</p>
                <p role="status" className="text-sm">
                  {qr.status === "waiting"
                    ? "Waiting for the scan..."
                    : "Payment received. Placing your order..."}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={simulateScan}
                    disabled={busy || qr.status === "done"}
                    className={smallButton}
                  >
                    Simulate scan (no phone needed)
                  </button>
                  <button
                    type="button"
                    onClick={createQr}
                    disabled={busy || qr.status === "done"}
                    className={smallButton}
                  >
                    New QR code
                  </button>
                </div>
              </>
            )}
            <p className="text-xs text-ink/60">
              To scan with a phone, open this store on the phone through your
              computer&apos;s network address, on the same Wi-Fi.
            </p>
          </div>
        )}

        {/* Pay Later */}
        {method === "paylater" && (
          <div className="space-y-2">
            <p className={noticeClass}>
              <strong>Buy now, pay later.</strong> Nothing is charged today. Pay{" "}
              <strong>{totalText}</strong> by <strong>{dueText}</strong> (
              {PAY_LATER_DAYS} days).
            </p>
            <p className="text-sm text-ink/70">
              No interest and no fees in this test.
            </p>
          </div>
        )}

        {/* Cash on delivery */}
        {method === "cod" && (
          <p className={noticeClass}>
            You pay <strong>{totalText}</strong> in cash when your order is
            delivered. Nothing is charged now.
          </p>
        )}

        {shownError && (
          <p role="alert" className="text-sm font-bold text-[#b3261e]">
            {shownError}
          </p>
        )}

        {method !== "qr" && (
          <button
            type="submit"
            disabled={busy}
            className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-60"
          >
            {buttonText}
          </button>
        )}
      </form>
    </div>
  );
}
