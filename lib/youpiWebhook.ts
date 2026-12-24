// Checks and reads the messages the YouPI-PG gateway sends to the store.
//
// The gateway's webhook contract (from its README):
//   X-Gateway-Signature      sha256=<hex>   HMAC-SHA256(secret, rawBody)
//   X-Gateway-Timestamp      milliseconds   when the delivery was FIRST signed
//   X-Gateway-Signature-V2   sha256=<hex>   HMAC-SHA256(secret, "<timestamp>.<rawBody>")
//   X-Gateway-Delivery-Id    uuid           the same on every retry
// A failed delivery is retried for up to an hour, with the same bytes.

import { createHmac, timingSafeEqual } from "node:crypto";

export const MAX_BODY_BYTES = 16 * 1024;
/** The gateway retries for up to an hour, so a signed timestamp may be that old */
export const MAX_AGE_MS = 2 * 60 * 60 * 1000;
/** How far ahead of our clock a timestamp may be */
export const MAX_FUTURE_MS = 5 * 60 * 1000;

function hmacHex(secret: string, data: Uint8Array): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

function sameSignature(header: string | null, expectedHex: string): boolean {
  if (!header) return false;
  const given = Buffer.from(header.trim().toLowerCase());
  const expected = Buffer.from(`sha256=${expectedHex}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function signV1(secret: string, rawBody: Uint8Array): string {
  return `sha256=${hmacHex(secret, rawBody)}`;
}

export function signV2(
  secret: string,
  timestampMs: string | number,
  rawBody: Uint8Array,
): string {
  return `sha256=${hmacHex(secret, Buffer.concat([Buffer.from(`${timestampMs}.`), rawBody]))}`;
}

export type SignatureResult = { ok: true } | { ok: false; reason: string };

/**
 * The message must carry a valid signature over the exact bytes received.
 * When the signed timestamp is present too, it must be valid and recent.
 * (A repeated delivery is stopped separately, by its delivery id.)
 */
export function checkSignature(options: {
  secret: string;
  rawBody: Uint8Array;
  signature: string | null;
  signatureV2: string | null;
  timestamp: string | null;
  now?: number;
}): SignatureResult {
  const { secret, rawBody, signature, signatureV2, timestamp } = options;
  const now = options.now ?? Date.now();

  if (!secret) return { ok: false, reason: "no secret" };
  if (!sameSignature(signature, hmacHex(secret, rawBody))) {
    return { ok: false, reason: "bad signature" };
  }

  if (signatureV2 !== null || timestamp !== null) {
    if (
      signatureV2 === null ||
      timestamp === null ||
      !/^\d{10,16}$/.test(timestamp)
    ) {
      return { ok: false, reason: "bad timestamp headers" };
    }
    if (
      !sameSignature(
        signatureV2,
        hmacHex(secret, Buffer.concat([Buffer.from(`${timestamp}.`), rawBody])),
      )
    ) {
      return { ok: false, reason: "bad signature v2" };
    }
    const age = now - Number(timestamp);
    if (age > MAX_AGE_MS) return { ok: false, reason: "too old" };
    if (age < -MAX_FUTURE_MS) return { ok: false, reason: "from the future" };
  }

  return { ok: true };
}

export type WebhookEvent = {
  deliveryId: string;
  orderId: string;
  event: string;
  settlementState: string | null;
  method: string | null;
  amountPaise: number;
  currency: string | null;
  utr: string | null;
  paymentId: string | null;
};

const text = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.length > 0 && value.length <= max
    ? value
    : null;

/** "499.00" -> 49900, without any floating point maths */
function rupeesToPaise(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{1,9}(\.\d{1,2})?$/.test(value))
    return null;
  const [rupees, paise = ""] = value.split(".");
  return Number(rupees) * 100 + Number(paise.padEnd(2, "0"));
}

export function parseWebhookEvent(
  rawBody: Uint8Array,
  headers: { deliveryId: string | null; event: string | null },
): { ok: true; event: WebhookEvent } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(rawBody).toString("utf8"));
  } catch {
    return { ok: false, error: "not JSON" };
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { ok: false, error: "not an object" };
  }
  const body = data as Record<string, unknown>;

  const deliveryId =
    text(body.deliveryId, 200) ?? text(headers.deliveryId, 200);
  if (!deliveryId) return { ok: false, error: "no delivery id" };
  if (
    headers.deliveryId &&
    body.deliveryId &&
    headers.deliveryId !== body.deliveryId
  ) {
    return { ok: false, error: "delivery id mismatch" };
  }

  const event = text(body.event, 60) ?? text(headers.event, 60);
  if (!event) return { ok: false, error: "no event" };
  if (headers.event && body.event && headers.event !== body.event) {
    return { ok: false, error: "event mismatch" };
  }

  const orderId = text(body.orderId, 100);
  if (!orderId) return { ok: false, error: "no order id" };

  let amountPaise: number | null = null;
  if (body.amountPaise !== undefined) {
    if (
      typeof body.amountPaise !== "number" ||
      !Number.isSafeInteger(body.amountPaise) ||
      body.amountPaise < 0
    ) {
      return { ok: false, error: "bad amount" };
    }
    amountPaise = body.amountPaise;
  }
  if (body.amount !== undefined) {
    const fromRupees = rupeesToPaise(body.amount);
    if (fromRupees === null) return { ok: false, error: "bad amount" };
    if (amountPaise !== null && amountPaise !== fromRupees)
      return { ok: false, error: "amount mismatch" };
    amountPaise = amountPaise ?? fromRupees;
  }
  if (amountPaise === null) return { ok: false, error: "no amount" };

  return {
    ok: true,
    event: {
      deliveryId,
      orderId,
      event,
      settlementState: text(body.settlementState, 60),
      method: text(body.method, 30),
      amountPaise,
      currency: text(body.currency, 10),
      utr: text(body.utr, 60),
      paymentId: text(body.paymentId, 100),
    },
  };
}
