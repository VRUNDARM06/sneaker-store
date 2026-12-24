// Opens the YouPI-PG payment window from the browser.
//
// The gateway serves a small script (youpi.js) that adds window.Youpi.pay().
// Set these in .env.local:
//   NEXT_PUBLIC_YOUPI_URL   where the gateway's checkout is, e.g. http://localhost:7000
//   NEXT_PUBLIC_YOUPI_KEY   your merchant public key from the gateway's admin panel
// The browser result only updates the screen. The order is marked paid by the
// signed message the gateway sends to /api/youpi/webhook, never by this.

export type YoupiResult = { status?: string; utr?: string; order_id?: string };

type YoupiPayOptions = {
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  handler: (response: YoupiResult) => void;
  onClose: () => void;
};

declare global {
  interface Window {
    Youpi?: { pay: (options: YoupiPayOptions) => void };
  }
}

export function gatewayConfig() {
  return {
    url: (process.env.NEXT_PUBLIC_YOUPI_URL ?? "").trim().replace(/\/+$/, ""),
    key: (process.env.NEXT_PUBLIC_YOUPI_KEY ?? "").trim(),
  };
}

export function isGatewayConfigured(): boolean {
  const { url, key } = gatewayConfig();
  return url !== "" && key !== "";
}

let loading: Promise<void> | null = null;

export function loadYoupi(timeoutMs = 10000): Promise<void> {
  if (typeof window === "undefined")
    return Promise.reject(new Error("Not in a browser"));
  if (window.Youpi?.pay) return Promise.resolve();
  if (loading) return loading;

  const { url, key } = gatewayConfig();
  if (!url || !key)
    return Promise.reject(new Error("The gateway is not set up"));

  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `${url}/youpi.js`;
    script.async = true;
    script.dataset.youpiKey = key;
    script.dataset.currency = "INR";

    const fail = (message: string) => {
      loading = null;
      script.remove();
      reject(new Error(message));
    };
    const timer = setTimeout(
      () => fail("The gateway took too long to answer"),
      timeoutMs,
    );

    script.onload = () => {
      clearTimeout(timer);
      if (window.Youpi?.pay) resolve();
      else fail("The gateway script loaded, but it has no pay function");
    };
    script.onerror = () => {
      clearTimeout(timer);
      fail("The gateway script could not be loaded");
    };

    document.head.appendChild(script);
  });

  return loading;
}

export async function openYoupiPayment(options: {
  orderId: string;
  amountRupees: number;
  description: string;
  onDone: (result: YoupiResult) => void;
  onClose: () => void;
}): Promise<void> {
  await loadYoupi();
  window.Youpi!.pay({
    order_id: options.orderId,
    amount: options.amountRupees,
    currency: "INR",
    name: "Sneaker Store",
    description: options.description,
    handler: options.onDone,
    onClose: options.onClose,
  });
}
