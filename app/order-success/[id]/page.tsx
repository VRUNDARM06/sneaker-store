"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import YoupiPay from "@/components/YoupiPay";
import {
  PAYMENT_HOLD_MINUTES,
  canPay,
  formatDueDate,
  hasInvoice,
  isWaiting,
  methodLabel,
  payLaterDueDate,
  statusLabel,
} from "@/lib/orderStatus";

type Order = {
  id: string;
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  payment_method: string;
  created_at: string;
  review_reason: string | null;
  address: {
    fullName: string;
    line: string;
    city: string;
    state: string;
    pincode: string;
  };
  order_items: {
    quantity: number;
    price: number;
    product_variants: {
      size: number;
      color: string;
      products: { name: string };
    };
  }[];
};

const ORDER_COLUMNS =
  "id, total, discount, coupon_code, status, payment_method, created_at, review_reason, address, order_items(quantity, price, product_variants(size, color, products(name)))";

function headline(order: Order): { icon: string; title: string; text: string } {
  const orderNumber = `#${order.id.slice(0, 8).toUpperCase()}`;
  switch (order.status) {
    case "placed":
      if (order.payment_method === "paylater") {
        return {
          icon: "✅",
          title: "Order placed!",
          text: `Order ${orderNumber}. Nothing is charged today. Pay ₹${order.total.toLocaleString("en-IN")} by ${formatDueDate(payLaterDueDate(order.created_at))}.`,
        };
      }
      return {
        icon: "✅",
        title: "Order placed!",
        text: `Order ${orderNumber}. Pay ₹${order.total.toLocaleString("en-IN")} in cash on delivery.`,
      };
    case "paid":
      if (order.payment_method !== "upi") {
        return {
          icon: "✅",
          title: "Payment successful!",
          text: `Order ${orderNumber} was paid via ${methodLabel(order.payment_method)}. Thank you!`,
        };
      }
      return {
        icon: "✅",
        title: "Payment confirmed!",
        text: `Order ${orderNumber} is paid. Thank you!`,
      };
    case "pending_payment":
      return {
        icon: "⏳",
        title: "Waiting for your payment",
        text: `Order ${orderNumber}. Your shoes are held for ${PAYMENT_HOLD_MINUTES} minutes.`,
      };
    case "payment_observed":
      return {
        icon: "🕒",
        title: "Payment received",
        text: `Order ${orderNumber}. We saw your payment. It becomes paid once the store has confirmed the money in its bank account. This page updates by itself.`,
      };
    case "expired":
      return {
        icon: "⌛",
        title: "This order expired",
        text: `Order ${orderNumber} was not paid in time, so the shoes were released. If you did pay, please contact the store with this order number.`,
      };
    case "cancelled":
      return {
        icon: "✖️",
        title: "Order cancelled",
        text: `Order ${orderNumber} was cancelled.`,
      };
    case "payment_failed":
      return {
        icon: "⚠️",
        title: "Payment did not go through",
        text: `Order ${orderNumber} could not be paid, so the shoes were released.`,
      };
    case "needs_review":
      return {
        icon: "🔎",
        title: "Payment under review",
        text: `We received money for order ${orderNumber}, but the store needs to check it. Please contact the store and quote this order number.`,
      };
    default:
      return {
        icon: "📦",
        title: statusLabel(order.status),
        text: `Order ${orderNumber}.`,
      };
  }
}

function OrderDetails() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelError, setCancelError] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", params.id)
      .single();

    if (error) {
      setError(error.message);
    } else {
      setOrder(data as unknown as Order);
    }
    setLoading(false);
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  // While the order is waiting, look again every few seconds
  const status = order?.status;
  useEffect(() => {
    if (!status || !isWaiting(status)) return;
    const every = status === "payment_observed" ? 15000 : 5000;
    const timer = setInterval(async () => {
      if (status === "pending_payment") {
        // gives the shoes back if the time ran out
        await createClient().rpc("expire_pending_orders");
      }
      await load();
    }, every);
    return () => clearInterval(timer);
  }, [status, load]);

  async function cancelOrder() {
    setCancelError("");
    const { error } = await createClient().rpc("cancel_pending_order", {
      p_order: params.id,
    });
    if (error) {
      setCancelError(error.message);
      return;
    }
    setConfirmCancel(false);
    await load();
  }

  if (loading) {
    return (
      <div role="status" aria-label="Loading your order" className="space-y-4">
        <div className="mx-auto h-24 w-2/3 animate-pulse bg-ink/50" />
        <div className="h-64 animate-pulse border-2 border-gray-600 bg-ink/50" />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="border-2 border-dashed border-paper p-8 text-center">
        <p className="mb-4 text-red-400">Could not find this order. {error}</p>
        <Link href="/orders" className="underline hover:text-gold">
          Back to my orders
        </Link>
      </div>
    );
  }

  const subtotal = order.total + order.discount;
  const isCod = order.payment_method === "cod";
  const { icon, title, text } = headline(order);
  const heldUntil = new Date(
    new Date(order.created_at).getTime() + PAYMENT_HOLD_MINUTES * 60 * 1000,
  ).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });

  return (
    <div>
      <div className="rise mb-8 text-center">
        <p className="text-5xl" aria-hidden="true">
          {icon}
        </p>
        <h1 className="mt-3 text-4xl">{title}</h1>
        <p className="mx-auto mt-3 max-w-md text-gray-300">{text}</p>
        {order.status === "pending_payment" && (
          <p className="mt-1 text-sm text-gray-400">
            Held until about {heldUntil}.
          </p>
        )}
      </div>

      {canPay(order.status) && (
        <div className="mb-8 flex flex-wrap items-center justify-center gap-4">
          <YoupiPay
            orderId={order.id}
            amountRupees={order.total}
            autoOpen={searchParams.get("pay") === "1"}
            onFinished={load}
          />
          {!confirmCancel ? (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              className="border-2 border-paper px-4 py-3 font-bold hover:bg-paper hover:text-ink"
            >
              Cancel this order
            </button>
          ) : (
            <span className="flex items-center gap-3">
              <span className="text-sm">Cancel and release the shoes?</span>
              <button
                type="button"
                onClick={cancelOrder}
                className="bg-signal px-4 py-2 font-bold text-paper"
              >
                Yes, cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="border-2 border-paper px-4 py-2 font-bold"
              >
                Keep it
              </button>
            </span>
          )}
          {cancelError && (
            <p
              role="alert"
              className="w-full text-center text-sm font-bold text-red-300"
            >
              {cancelError}
            </p>
          )}
        </div>
      )}

      {/* Receipt */}
      <section className="rise border-2 border-ink bg-paper text-ink shadow-hard">
        <div aria-hidden="true">
          <div className="h-2 bg-signal" />
          <div className="h-2 bg-ink" />
          <div className="h-2 bg-gold" />
        </div>

        <div className="p-5">
          <ul className="divide-y-2 divide-dashed divide-ink/30 border-b-2 border-dashed border-ink/30">
            {order.order_items.map((item, index) => (
              <li
                key={index}
                className="flex justify-between gap-4 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-bold">
                    {item.product_variants.products.name}
                  </p>
                  <p className="text-ink/70">
                    {item.product_variants.color}, UK{" "}
                    {item.product_variants.size}, Qty {item.quantity}
                  </p>
                </div>
                <p className="shrink-0">
                  ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-3 space-y-2">
            {order.discount > 0 && (
              <>
                <div className="flex justify-between text-sm">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toLocaleString("en-IN")}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#b3261e]">
                  <span>Coupon {order.coupon_code} (10% off)</span>
                  <span>−₹{order.discount.toLocaleString("en-IN")}</span>
                </div>
              </>
            )}
            <div className="flex items-center justify-between">
              <span className="font-display text-xl">
                {order.status === "paid"
                  ? "Total paid"
                  : order.payment_method === "paylater"
                    ? "Total due"
                    : isCod
                      ? "Total to pay"
                      : "Total"}
              </span>
              <span className="font-display text-2xl">
                ₹{order.total.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <div className="mt-5 border-t-2 border-dashed border-ink/30 pt-4 text-sm">
            <p className="font-bold">Delivering to</p>
            <p>{order.address.fullName}</p>
            <p className="text-ink/70">
              {order.address.line}, {order.address.city}, {order.address.state}{" "}
              - {order.address.pincode}
            </p>
          </div>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap gap-4">
        <Link
          href="/shop"
          className="bg-gold px-6 py-3 font-bold text-ink shadow-hard"
        >
          Continue shopping
        </Link>
        <Link
          href="/orders"
          className="border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
        >
          My orders
        </Link>
        {hasInvoice(order.status) && (
          <Link
            href={`/invoice/${order.id}`}
            className="border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
          >
            Invoice
          </Link>
        )}
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10 sm:px-8">
      <Suspense
        fallback={<p className="text-gray-400">Loading your order...</p>}
      >
        <OrderDetails />
      </Suspense>
    </main>
  );
}
