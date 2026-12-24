"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  canPay,
  formatDueDate,
  hasInvoice,
  methodLabel,
  payLaterDueDate,
  statusBadgeClass,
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
  order_items: {
    quantity: number;
    price: number;
    product_variants: {
      size: number;
      color: string;
      products: { name: string; brand: string };
    };
  }[];
};

function paymentLine(order: {
  status: string;
  payment_method: string;
  created_at: string;
}): string {
  const label = methodLabel(order.payment_method);
  if (order.payment_method === "cod")
    return "Cash on Delivery, pay when delivered";
  if (order.payment_method === "paylater") {
    return `Pay later, due by ${formatDueDate(payLaterDueDate(order.created_at))}`;
  }
  switch (order.status) {
    case "pending_payment":
      return "Waiting for your UPI payment";
    case "payment_observed":
      return "Payment received, waiting for the store to confirm it";
    case "paid":
      return `Paid via ${label}`;
    case "needs_review":
      return "Payment under review, please contact the store";
    default:
      return `${label}, ${statusLabel(order.status).toLowerCase()}`;
  }
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();

      // The saved session is enough here: the database only returns this customer's orders anyway
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/login");
        return;
      }

      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, total, discount, coupon_code, status, payment_method, created_at, order_items(quantity, price, product_variants(size, color, products(name, brand)))",
        )
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (error) {
        setError(error.message);
      } else {
        setOrders((data ?? []) as unknown as Order[]);
      }
      setLoading(false);
    }
    load();
  }, [router]);

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8">
        <h1 className="mb-8 text-4xl">My Orders</h1>
        <div
          aria-label="Loading your orders"
          role="status"
          className="space-y-8"
        >
          {[0, 1].map((i) => (
            <div
              key={i}
              className="h-56 animate-pulse border-2 border-gray-600 bg-ink/50"
            />
          ))}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-8">
      <h1 className="mb-8 text-4xl">My Orders</h1>

      {error && <p className="mb-4 text-red-400">{error}</p>}

      {orders.length === 0 ? (
        <div className="rise border-2 border-dashed border-paper p-8 text-center">
          <p className="mb-6 text-lg text-gray-300">You have no orders yet.</p>
          <Link
            href="/shop"
            className="inline-block bg-gold px-6 py-3 font-bold text-ink shadow-hard"
          >
            Go to shop
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {orders.map((order) => {
            return (
              <article
                key={order.id}
                className="rise border-2 border-ink bg-paper text-ink shadow-hard"
              >
                {/* Track-jacket stripes */}
                <div aria-hidden="true">
                  <div className="h-2 bg-signal" />
                  <div className="h-2 bg-ink" />
                  <div className="h-2 bg-gold" />
                </div>

                <div className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-display text-xl">
                        Order #{order.id.slice(0, 8).toUpperCase()}
                      </p>
                      <p className="text-sm text-ink/70">
                        {new Date(order.created_at).toLocaleDateString(
                          "en-IN",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          },
                        )}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 text-xs font-bold uppercase ${statusBadgeClass(
                        order.status,
                      )}`}
                    >
                      {statusLabel(order.status)}
                    </span>
                  </div>

                  <ul className="mt-4 divide-y-2 divide-dashed divide-ink/30 border-y-2 border-dashed border-ink/30">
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
                          ₹
                          {(item.price * item.quantity).toLocaleString("en-IN")}
                        </p>
                      </li>
                    ))}
                  </ul>

                  {order.discount > 0 && (
                    <div className="mt-3 flex justify-between text-sm font-bold text-[#b3261e]">
                      <span>Coupon {order.coupon_code} (10% off)</span>
                      <span>−₹{order.discount.toLocaleString("en-IN")}</span>
                    </div>
                  )}

                  <div className="mt-3 flex items-center justify-between gap-4">
                    <p className="text-sm text-ink/70">{paymentLine(order)}</p>
                    <p className="font-display text-2xl">
                      ₹{order.total.toLocaleString("en-IN")}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">
                    {canPay(order.status) && (
                      <Link
                        href={`/order-success/${order.id}?pay=1`}
                        className="bg-gold px-4 py-2 text-sm font-bold text-ink shadow-hard"
                      >
                        Pay now
                      </Link>
                    )}
                    <Link
                      href={`/order-success/${order.id}`}
                      className="border-2 border-ink px-4 py-2 text-sm font-bold hover:bg-ink hover:text-paper"
                    >
                      View details
                    </Link>
                    {hasInvoice(order.status) && (
                      <Link
                        href={`/invoice/${order.id}`}
                        className="bg-ink px-4 py-2 text-sm font-bold text-paper hover:bg-gold hover:text-ink"
                      >
                        Invoice
                      </Link>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
