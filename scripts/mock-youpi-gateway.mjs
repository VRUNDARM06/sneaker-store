// A MOCK of the YouPI-PG payment gateway, for testing the store on your own computer.
//
//   node scripts/mock-youpi-gateway.mjs
//
// This is NOT the real YouPI-PG and it moves no money. It does three things:
//   1. Serves a small payment window at http://localhost:7000/youpi.js (like the real
//      gateway's youpi.js) with buttons that pretend a customer paid.
//   2. Sends the store messages signed the way the gateway's README describes
//      (X-Gateway-Signature, X-Gateway-Timestamp, X-Gateway-Signature-V2, X-Gateway-Delivery-Id).
//   3. Can also send bad messages (forged, replayed, too old, wrong amount) so you can
//      check that the store refuses them.
//
// Settings (environment variables):
//   YOUPI_WEBHOOK_SECRET  the same secret as in the store's .env.local   (required)
//   STORE_WEBHOOK_URL     where the store listens   (default http://localhost:3000/api/youpi/webhook)
//   PORT                  default 7000

import crypto from "node:crypto";
import http from "node:http";
import { pathToFileURL } from "node:url";

const KINDS = [
  "observed",
  "reconciled",
  "reconciled_wrong_amount",
  "failed",
  "forged",
  "replay_last",
  "stale",
];
const MAX_BODY = 4 * 1024;

const hmac = (secret, data) =>
  crypto.createHmac("sha256", secret).update(data).digest("hex");

/** The window the store's checkout page opens (window.Youpi.pay) */
export function sdkSource() {
  return `(function () {
  var script = document.currentScript;
  var base = script && script.src ? new URL(script.src).origin : (window.__YOUPI_MOCK_BASE__ || location.origin);
  var panel = null;

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text) node.textContent = text;
    return node;
  }

  function pay(options) {
    if (panel) panel.remove();
    var amountPaise = Math.round(Number(options.amount) * 100);
    panel = el("div", { role: "dialog", "aria-label": "Mock payment window", style: "position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif" });
    var card = el("div", { style: "background:#fff;color:#111;max-width:420px;width:100%;padding:20px;border:3px dashed #b3261e;max-height:90vh;overflow:auto" });
    card.appendChild(el("p", { style: "margin:0 0 8px;font-weight:700;color:#b3261e" }, "MOCK payment window. This is not the real YouPI-PG. No real money."));
    card.appendChild(el("h2", { style: "margin:0 0 4px;font-size:22px" }, "Pay Rs " + (amountPaise / 100).toFixed(2)));
    card.appendChild(el("p", { style: "margin:0 0 12px;color:#444;font-size:14px" }, options.name + ": " + options.description + " (order " + options.order_id + ")"));
    var result = el("p", { role: "status", style: "min-height:20px;font-size:13px;font-weight:700;margin:12px 0 0" });

    function send(kind, closeAfter) {
      result.textContent = "Sending...";
      return fetch(base + "/mock/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId: options.order_id, amountPaise: amountPaise, kind: kind })
      }).then(function (r) { return r.json(); }).then(function (r) {
        result.textContent = r.error ? "Error: " + r.error : "Sent (" + kind + "). The store answered " + r.status + ".";
        if (!r.error && r.status === 200 && (kind === "observed" || kind === "reconciled") && typeof options.handler === "function") {
          options.handler({ status: kind === "observed" ? "OBSERVED_SUCCESS" : "RECONCILED", order_id: options.order_id });
        }
      }).catch(function () { result.textContent = "Could not reach the mock gateway."; });
    }

    [
      ["observed", "1. I paid (a bank alert was seen)"],
      ["reconciled", "2. The bank statement was checked (money confirmed)"],
      ["reconciled_wrong_amount", "Test: confirm a payment of the wrong amount"],
      ["failed", "Test: the payment failed"],
      ["forged", "Test: send a forged message (wrong signature)"],
      ["replay_last", "Test: send the last message again"],
      ["stale", "Test: send a message signed 3 hours ago"]
    ].forEach(function (b) {
      var btn = el("button", { type: "button", "data-kind": b[0], style: "display:block;width:100%;text-align:left;margin:6px 0;padding:10px;border:2px solid #111;background:" + (b[0] === "observed" || b[0] === "reconciled" ? "#f5b82e" : "#eee") + ";cursor:pointer;font-size:14px" }, b[1]);
      btn.addEventListener("click", function () { send(b[0]); });
      card.appendChild(btn);
    });
    card.appendChild(result);

    var close = el("button", { type: "button", "data-close": "1", style: "margin-top:14px;padding:8px 14px;border:2px solid #111;background:#fff;cursor:pointer" }, "Close");
    close.addEventListener("click", function () {
      panel.remove(); panel = null;
      if (typeof options.onClose === "function") options.onClose();
    });
    card.appendChild(close);
    panel.appendChild(card);
    document.body.appendChild(panel);
  }

  window.Youpi = { pay: pay };
})();`;
}

export function createMockGateway({
  port = 7000,
  webhookUrl = "http://localhost:3000/api/youpi/webhook",
  secret,
  log = () => {},
} = {}) {
  if (!secret)
    throw new Error("A webhook secret is needed (YOUPI_WEBHOOK_SECRET)");

  const referenceByOrder = new Map();
  let last = null;

  const reference = (orderId) => {
    if (!referenceByOrder.has(orderId))
      referenceByOrder.set(
        orderId,
        String(Math.floor(1e11 + Math.random() * 9e11)),
      );
    return referenceByOrder.get(orderId);
  };

  function message({ orderId, amountPaise, kind }) {
    const event =
      kind === "observed"
        ? "OBSERVED_SUCCESS"
        : kind === "failed"
          ? "FAILED"
          : "RECONCILED";
    const paise = kind === "reconciled_wrong_amount" ? 100 : amountPaise;
    return {
      event,
      settlementState: event === "RECONCILED" ? "RECONCILED" : "NOT_RECONCILED",
      method: "UPI",
      orderId,
      amount: `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`,
      amountPaise: paise,
      utr: reference(orderId),
      paymentId: crypto.randomUUID(),
      deliveryId: crypto.randomUUID(),
      timestamp: Date.now(),
      verificationTag: "MOCK",
      verificationLevel: "MOCK",
    };
  }

  function signed(
    payload,
    { wrongSecret = false, timestamp = Date.now() } = {},
  ) {
    const raw = Buffer.from(JSON.stringify(payload));
    const key = wrongSecret ? "not-the-secret" : secret;
    return {
      raw,
      headers: {
        "content-type": "application/json",
        "x-gateway-event": payload.event,
        "x-gateway-delivery-id": payload.deliveryId,
        "x-gateway-timestamp": String(timestamp),
        "x-gateway-signature": `sha256=${hmac(key, raw)}`,
        "x-gateway-signature-v2": `sha256=${hmac(key, Buffer.concat([Buffer.from(`${timestamp}.`), raw]))}`,
      },
    };
  }

  async function post(delivery) {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: delivery.headers,
      body: delivery.raw,
    });
    return response.status;
  }

  async function send(input) {
    let delivery;
    if (input.kind === "replay_last") {
      if (!last)
        return {
          error: "Nothing has been sent yet, so there is nothing to repeat.",
        };
      delivery = last;
    } else {
      const payload = message(input);
      delivery =
        input.kind === "forged"
          ? signed(payload, { wrongSecret: true })
          : input.kind === "stale"
            ? signed(payload, { timestamp: Date.now() - 3 * 60 * 60 * 1000 })
            : signed(payload);
      last = delivery;
    }
    const status = await post(delivery);
    log(
      `sent ${input.kind} for order ${input.orderId}: the store answered ${status}`,
    );
    return { sent: true, kind: input.kind, status };
  }

  const cors = {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  };
  const json = (res, status, body) => {
    res.writeHead(status, { ...cors, "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  const server = http.createServer(async (req, res) => {
    const path = new URL(req.url ?? "/", "http://localhost").pathname;
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, cors);
        return res.end();
      }
      if (req.method === "GET" && path === "/youpi.js") {
        res.writeHead(200, {
          ...cors,
          "content-type": "application/javascript; charset=utf-8",
        });
        return res.end(sdkSource());
      }
      if (req.method === "GET" && path === "/health")
        return json(res, 200, { ok: true, mock: true });

      if (req.method === "POST" && path === "/mock/send") {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > MAX_BODY) return json(res, 413, { error: "Too large" });
          chunks.push(chunk);
        }
        let input;
        try {
          input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        } catch {
          return json(res, 400, { error: "Not JSON" });
        }
        const ok =
          input &&
          typeof input === "object" &&
          KINDS.includes(input.kind) &&
          typeof input.orderId === "string" &&
          input.orderId.length > 0 &&
          input.orderId.length <= 100 &&
          Number.isSafeInteger(input.amountPaise) &&
          input.amountPaise >= 0 &&
          input.amountPaise <= 1_000_000_000;
        if (!ok) return json(res, 400, { error: "Bad request" });
        return json(res, 200, await send(input));
      }
      return json(res, 404, { error: "Not found" });
    } catch (error) {
      log(`error: ${error instanceof Error ? error.message : error}`);
      return json(res, 502, { error: "Could not reach the store" });
    }
  });

  return {
    server,
    listen: () =>
      new Promise((resolve) =>
        server.listen(port, "127.0.0.1", () => resolve(server.address().port)),
      ),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

// Run directly:  node scripts/mock-youpi-gateway.mjs
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const secret = process.env.YOUPI_WEBHOOK_SECRET;
  if (!secret) {
    console.error(
      "Set YOUPI_WEBHOOK_SECRET to the same value as in the store's .env.local, then start again.",
    );
    console.error(
      'PowerShell:  $env:YOUPI_WEBHOOK_SECRET="your-secret"; node scripts/mock-youpi-gateway.mjs',
    );
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 7000);
  const webhookUrl =
    process.env.STORE_WEBHOOK_URL ?? "http://localhost:3000/api/youpi/webhook";
  const gateway = createMockGateway({
    port,
    webhookUrl,
    secret,
    log: (m) => console.log(new Date().toLocaleTimeString(), m),
  });
  const listening = await gateway.listen();
  console.log("MOCK YouPI-PG gateway (for testing only, no real money)");
  console.log(
    `  payment window script: http://localhost:${listening}/youpi.js`,
  );
  console.log(`  messages are sent to:  ${webhookUrl}`);
  console.log("Press Ctrl + C to stop.");
}
