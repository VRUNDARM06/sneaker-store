"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  payment_method: string;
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

const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  upi: "UPI",
  netbanking: "Net Banking",
  wallet: "Wallet",
  qr: "QR Code",
  cod: "Cash on Delivery",
};

function OrderDetails() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, total, discount, coupon_code, status, payment_method, address, order_items(quantity, price, product_variants(size, color, products(name)))",
        )
        .eq("id", params.id)
        .single();

      if (error) {
        setError(error.message);
      } else {
        setOrder(data as unknown as Order);
      }
      setLoading(false);
    }
    load();
  }, [params.id]);

  if (loading) {
    return <p className="text-gray-500">Loading your order...</p>;
  }

  if (error || !order) {
    return (
      <div>
        <p className="text-red-500">Could not find this order. {error}</p>
        <Link href="/shop" className="mt-4 inline-block underline">
          Back to shop
        </Link>
      </div>
    );
  }

  const isCod = order.payment_method === "cod";
  const methodLabel =
    METHOD_LABELS[order.payment_method] ?? order.payment_method;
  const subtotal = order.total + order.discount;

  return (
    <div>
      <div className="mb-6 text-center">
        <p className="text-5xl">✅</p>
        <h1 className="mt-2 text-3xl font-bold">
          {isCod ? "Order placed!" : "Payment successful!"}
        </h1>
        <p className="mt-1 text-gray-400">
          Order #{order.id.slice(0, 8).toUpperCase()} · Status: {order.status}
        </p>
        <p className="text-gray-400">
          {isCod
            ? `Pay ₹${order.total.toLocaleString("en-IN")} in cash on delivery`
            : `Paid via ${methodLabel}`}
        </p>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-700 p-4">
        {order.order_items.map((item, index) => (
          <div key={index} className="flex justify-between text-sm">
            <div>
              <p className="font-semibold">
                {item.product_variants.products.name}
              </p>
              <p className="text-gray-400">
                {item.product_variants.color} · UK {item.product_variants.size}{" "}
                · Qty {item.quantity}
              </p>
            </div>
            <p>₹{(item.price * item.quantity).toLocaleString("en-IN")}</p>
          </div>
        ))}

        <div className="space-y-2 border-t border-gray-700 pt-3">
          {order.discount > 0 && (
            <>
              <div className="flex justify-between text-sm text-gray-300">
                <span>Subtotal</span>
                <span>₹{subtotal.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between text-sm text-gold">
                <span>Coupon {order.coupon_code} (10% off)</span>
                <span>−₹{order.discount.toLocaleString("en-IN")}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-lg font-bold">
            <span>{isCod ? "Total to pay" : "Total paid"}</span>
            <span>₹{order.total.toLocaleString("en-IN")}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-gray-700 p-4 text-sm">
        <p className="mb-1 font-semibold">Delivering to</p>
        <p>{order.address.fullName}</p>
        <p className="text-gray-400">
          {order.address.line}, {order.address.city}, {order.address.state} -{" "}
          {order.address.pincode}
        </p>
      </div>

      <div className="mt-6 flex gap-4">
        <Link
          href="/shop"
          className="flex-1 rounded-lg bg-white py-3 text-center font-semibold text-black"
        >
          Continue shopping
        </Link>
        <Link
          href="/orders"
          className="flex-1 rounded-lg border border-gray-500 py-3 text-center font-semibold"
        >
          My orders
        </Link>
        <Link
          href={`/invoice/${order.id}`}
          className="flex-1 rounded-lg border border-gray-500 py-3 text-center font-semibold"
        >
          Invoice
        </Link>
      </div>
    </div>
  );
}

export default function OrderSuccessPage() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <Suspense
        fallback={<p className="text-gray-500">Loading your order...</p>}
      >
        <OrderDetails />
      </Suspense>
    </main>
  );
}
