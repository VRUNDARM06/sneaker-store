"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ProductImage from "@/components/ProductImage";

type CartRow = {
  id: string;
  quantity: number;
  product_variants: {
    id: string;
    size: number;
    color: string;
    stock: number;
    products: {
      id: string;
      name: string;
      brand: string;
      price: number;
      discount_price: number | null;
      images: string[];
      color_images: Record<string, string | string[]> | null;
    };
  };
};

export default function CartPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [firstOrder, setFirstOrder] = useState(false);

  const loadCart = useCallback(async () => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login");
      return;
    }

    // First order? Then 10% off is applied automatically
    const { count } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    setFirstOrder((count ?? 0) === 0);

    const { data, error } = await supabase
      .from("cart_items")
      .select(
        "id, quantity, product_variants(id, size, color, stock, products(id, name, brand, price, discount_price, images, color_images))",
      )
      .eq("user_id", user.id);

    if (error) {
      setError(error.message);
    } else {
      setItems((data ?? []) as unknown as CartRow[]);
    }
    setLoading(false);
    window.dispatchEvent(new Event("cart-updated"));
  }, [router]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  async function changeQuantity(item: CartRow, newQuantity: number) {
    const maxAllowed = Math.min(item.product_variants.stock, 10);
    if (newQuantity < 1 || newQuantity > maxAllowed) return;

    const supabase = createClient();
    await supabase
      .from("cart_items")
      .update({ quantity: newQuantity })
      .eq("id", item.id);
    loadCart();
  }

  async function removeItem(item: CartRow) {
    const supabase = createClient();
    await supabase.from("cart_items").delete().eq("id", item.id);
    loadCart();
  }

  function unitPrice(item: CartRow) {
    const p = item.product_variants.products;
    return p.discount_price ?? p.price;
  }

  // The photo for the color that was chosen
  function photoFor(item: CartRow) {
    const { color, products } = item.product_variants;
    const raw = products.color_images?.[color];
    if (Array.isArray(raw)) return raw[0] ?? products.images[0];
    return raw ?? products.images[0];
  }

  const subtotal = items.reduce(
    (sum, item) => sum + unitPrice(item) * item.quantity,
    0,
  );
  const discount = firstOrder ? Math.round(subtotal / 10) : 0;
  const total = subtotal - discount;

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-6 py-10 sm:px-8">
        <p className="text-gray-400">Loading your cart...</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-10 sm:px-8">
      <h1 className="mb-8 text-4xl">Your Cart</h1>

      {firstOrder && (
        <div className="rise mb-6 border-2 border-gold bg-ink p-4">
          <p className="font-bold text-gold">First order offer: 10% off</p>
          <p className="mt-1 text-sm text-gray-300">
            Coupon{" "}
            <span className="border-2 border-gold px-2 font-bold text-gold">
              FIRST10
            </span>{" "}
            is applied automatically.
          </p>
        </div>
      )}

      {error && <p className="mb-4 text-red-400">{error}</p>}

      {items.length === 0 ? (
        <div>
          <p className="mb-6 text-gray-300">Your cart is empty.</p>
          <Link
            href="/shop"
            className="inline-block bg-gold px-6 py-3 font-bold text-ink shadow-hard"
          >
            Go to shop
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const variant = item.product_variants;
            const product = variant.products;
            const price = unitPrice(item);

            return (
              <div
                key={item.id}
                className="flex flex-col gap-4 border-2 border-gray-700 p-4 sm:flex-row"
              >
                <div className="relative h-44 w-full shrink-0 border-2 border-paper bg-[#ffffff] sm:h-24 sm:w-32">
                  {photoFor(item) && (
                    <ProductImage
                      src={photoFor(item)}
                      alt={`${product.name} in ${variant.color}`}
                      sizes="(min-width: 640px) 128px, 100vw"
                      className="object-contain"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/product/${product.id}`}
                    className="font-bold hover:text-gold"
                  >
                    {product.name}
                  </Link>
                  <p className="text-sm text-gray-300">
                    {product.brand}, {variant.color}, UK {variant.size}
                  </p>
                  <p className="mt-1 font-bold">
                    ₹{price.toLocaleString("en-IN")}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => changeQuantity(item, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="h-10 w-10 border-2 border-gray-500 sm:h-8 sm:w-8"
                    >
                      −
                    </button>
                    <span className="w-6 text-center">{item.quantity}</span>
                    <button
                      onClick={() => changeQuantity(item, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="h-10 w-10 border-2 border-gray-500 sm:h-8 sm:w-8"
                    >
                      +
                    </button>
                    <button
                      onClick={() => removeItem(item)}
                      className="ml-2 py-2 text-sm text-red-400 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t-2 border-gray-700 pt-3 font-bold sm:block sm:border-0 sm:pt-0 sm:text-right">
                  <span className="font-normal text-gray-300 sm:hidden">
                    Item total
                  </span>
                  <span>
                    ₹{(price * item.quantity).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            );
          })}

          <div className="space-y-2 border-t-2 border-gray-700 pt-4">
            <div className="flex justify-between text-gray-300">
              <span>Subtotal</span>
              <span>₹{subtotal.toLocaleString("en-IN")}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-gold">
                <span>Coupon FIRST10 (10% off)</span>
                <span>−₹{discount.toLocaleString("en-IN")}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-display text-2xl">Total</span>
              <span className="font-display text-2xl">
                ₹{total.toLocaleString("en-IN")}
              </span>
            </div>
          </div>

          <Link
            href="/checkout"
            className="block w-full bg-gold py-3 text-center font-bold text-ink shadow-hard"
          >
            Proceed to checkout
          </Link>
        </div>
      )}
    </main>
  );
}
