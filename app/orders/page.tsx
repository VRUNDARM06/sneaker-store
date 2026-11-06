"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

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

const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  upi: "UPI",
  qr: "QR Code",
  netbanking: "Net Banking",
  wallet: "Wallet",
  cod: "Cash on Delivery",
};

function statusStyle(status: string) {
  if (status === "paid") return "bg-green-900 text-green-300";
  if (status === "placed") return "bg-yellow-900 text-yellow-300";
  return "bg-gray-700 text-gray-300";
}

export default function OrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, total, discount, coupon_code, status, payment_method, created_at, order_items(quantity, price, product_variants(size, color, products(name, brand)))",
        )
        .eq("user_id", user.id)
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
      <main className="mx-auto max-w-3xl p-8">
        <p className="text-gray-500">Loading your orders...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="mb-6 text-3xl font-bold">My Orders</h1>

      {error && <p className="mb-4 text-red-500">{error}</p>}

      {orders.length === 0 ? (
        <div>
          <p className="mb-4 text-gray-400">You have no orders yet.</p>
          <Link
            href="/shop"
            className="inline-block rounded-lg bg-white px-5 py-2 font-semibold text-black"
          >
            Go to shop
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => {
            const isCod = order.payment_method === "cod";
            const methodLabel =
              METHOD_LABELS[order.payment_method] ?? order.payment_method;

            return (
              <div
                key={order.id}
                className="rounded-xl border border-gray-700 p-4"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-gray-700 pb-3">
                  <div>
                    <p className="font-semibold">
                      Order #{order.id.slice(0, 8).toUpperCase()}
                    </p>
                    <p className="text-sm text-gray-400">
                      {new Date(order.created_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${statusStyle(
                      order.status,
                    )}`}
                  >
                    {order.status}
                  </span>
                </div>

                <div className="space-y-2">
                  {order.order_items.map((item, index) => (
                    <div key={index} className="flex justify-between text-sm">
                      <div>
                        <p className="font-semibold">
                          {item.product_variants.products.name}
                        </p>
                        <p className="text-gray-400">
                          {item.product_variants.color} · UK{" "}
                          {item.product_variants.size} · Qty {item.quantity}
                        </p>
                      </div>
                      <p>
                        ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                      </p>
                    </div>
                  ))}
                </div>

                {order.discount > 0 && (
                  <div className="mt-3 flex justify-between border-t border-gray-700 pt-3 text-sm text-gold">
                    <span>Coupon {order.coupon_code} (10% off)</span>
                    <span>−₹{order.discount.toLocaleString("en-IN")}</span>
                  </div>
                )}

                <div className="mt-3 flex items-center justify-between border-t border-gray-700 pt-3">
                  <div className="text-sm text-gray-400">
                    <p>
                      {isCod
                        ? "Cash on Delivery · pay when delivered"
                        : `Paid via ${methodLabel}`}
                    </p>
                    <Link
                      href={`/order-success/${order.id}`}
                      className="underline hover:text-white"
                    >
                      View details
                    </Link>
                    <Link
                      href={`/invoice/${order.id}`}
                      className="ml-4 underline hover:text-white"
                    >
                      Invoice
                    </Link>
                  </div>
                  <p className="text-lg font-bold">
                    ₹{order.total.toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
