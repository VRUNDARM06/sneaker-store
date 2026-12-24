import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  MAX_BODY_BYTES,
  checkSignature,
  parseWebhookEvent,
} from "@/lib/youpiWebhook";

// Receives payment messages from the YouPI-PG gateway.
//
// 1. The signature is checked on the exact bytes received.
// 2. The message is read and checked for the fields we need.
// 3. The database function does the rest: it ignores repeats, checks the order and
//    the amount, and only marks an order paid for a RECONCILED message.
// The browser never decides whether an order is paid.

function reply(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
  const secret = process.env.YOUPI_WEBHOOK_SECRET;
  const databaseToken = process.env.YOUPI_DB_TOKEN;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!secret || !databaseToken || !supabaseUrl || !supabaseKey) {
    console.error(
      "YouPI webhook is not set up: check YOUPI_WEBHOOK_SECRET and YOUPI_DB_TOKEN in .env.local",
    );
    return reply({ error: "Webhook is not set up" }, 503);
  }

  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return reply({ error: "Too large" }, 413);
  }

  // The signature covers the raw bytes, so the body is read as bytes
  const rawBody = Buffer.from(await request.arrayBuffer());
  if (rawBody.length > MAX_BODY_BYTES) {
    return reply({ error: "Too large" }, 413);
  }

  const signature = checkSignature({
    secret,
    rawBody,
    signature: request.headers.get("x-gateway-signature"),
    signatureV2: request.headers.get("x-gateway-signature-v2"),
    timestamp: request.headers.get("x-gateway-timestamp"),
  });
  if (!signature.ok) {
    console.warn("YouPI webhook rejected:", signature.reason);
    return reply({ error: "Invalid signature" }, 401);
  }

  const parsed = parseWebhookEvent(rawBody, {
    deliveryId: request.headers.get("x-gateway-delivery-id"),
    event: request.headers.get("x-gateway-event"),
  });
  if (!parsed.ok) {
    console.warn("YouPI webhook could not be read:", parsed.error);
    return reply({ error: "Invalid message" }, 400);
  }
  const e = parsed.event;

  const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("apply_payment_event", {
    p_token: databaseToken,
    p_delivery_id: e.deliveryId,
    p_order_id: e.orderId,
    p_event: e.event,
    p_settlement_state: e.settlementState,
    p_method: e.method,
    p_amount_paise: e.amountPaise,
    p_currency: e.currency,
    p_utr: e.utr,
    p_gateway_payment_id: e.paymentId,
  });

  if (error) {
    // An error here makes the gateway try again later, which is what we want
    console.error("YouPI webhook database error:", error.message);
    return reply({ error: "Could not process" }, 500);
  }

  console.info(
    `YouPI webhook ${e.deliveryId}: ${e.event} for order ${e.orderId} -> ${data}`,
  );
  return reply({ received: true }, 200);
}
