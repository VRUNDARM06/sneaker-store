"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Variant = {
  id: string;
  size: number;
  color: string;
  stock: number;
};

type Props = {
  variants: Variant[];
  color: string;
  onColorChange: (color: string) => void;
};

export default function ProductOptions({
  variants,
  color,
  onColorChange,
}: Props) {
  const router = useRouter();
  const colors = Array.from(new Set(variants.map((v) => v.color)));

  const [size, setSize] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [adding, setAdding] = useState(false);

  const sizesForColor = variants
    .filter((v) => v.color === color)
    .sort((a, b) => a.size - b.size);

  const selected = sizesForColor.find((v) => v.size === size) ?? null;
  const maxQuantity = selected ? Math.min(selected.stock, 10) : 1;

  function chooseColor(c: string) {
    onColorChange(c);
    setSize(null);
    setQuantity(1);
    setMessage("");
  }

  function chooseSize(s: number) {
    setSize(s);
    setQuantity(1);
    setMessage("");
  }

  async function addToCart() {
    if (!selected) return;

    setAdding(true);
    setMessage("");
    setIsError(false);

    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      router.push("/login");
      return;
    }

    // Is this exact sneaker (color + size) already in the cart?
    const { data: existing } = await supabase
      .from("cart_items")
      .select("id, quantity")
      .eq("user_id", user.id)
      .eq("variant_id", selected.id)
      .maybeSingle();

    let error;

    if (existing) {
      const newQuantity = Math.min(
        existing.quantity + quantity,
        selected.stock,
      );
      const result = await supabase
        .from("cart_items")
        .update({ quantity: newQuantity })
        .eq("id", existing.id);
      error = result.error;
    } else {
      const result = await supabase.from("cart_items").insert({
        user_id: user.id,
        variant_id: selected.id,
        quantity,
      });
      error = result.error;
    }

    setAdding(false);

    if (error) {
      setIsError(true);
      setMessage(error.message);
      return;
    }

    setMessage("Added to cart!");
    window.dispatchEvent(new Event("cart-updated"));
  }

  return (
    <div className="mt-8 space-y-6">
      {/* Color */}
      <div>
        <p className="mb-2 font-bold">Color: {color}</p>
        <div className="flex gap-2">
          {colors.map((c) => (
            <button
              key={c}
              onClick={() => chooseColor(c)}
              className={`border-2 px-4 py-2 text-sm ${
                c === color
                  ? "border-paper bg-paper text-ink"
                  : "border-gray-500 text-gray-300 hover:border-paper"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>

      {/* Size */}
      <div>
        <p className="mb-2 font-bold">Size (UK)</p>
        <div className="flex flex-wrap gap-2">
          {sizesForColor.map((v) => (
            <button
              key={v.id}
              onClick={() => chooseSize(v.size)}
              disabled={v.stock === 0}
              className={`h-12 w-12 border-2 text-sm ${
                v.size === size
                  ? "border-paper bg-paper text-ink"
                  : "border-gray-500 text-gray-300 hover:border-paper"
              } disabled:cursor-not-allowed disabled:opacity-30`}
            >
              {v.size}
            </button>
          ))}
        </div>
        {selected && selected.stock <= 5 && (
          <p className="mt-2 text-sm text-gold">Only {selected.stock} left!</p>
        )}
      </div>

      {/* Quantity */}
      <div>
        <p className="mb-2 font-bold">Quantity</p>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={!selected}
            className="h-10 w-10 border-2 border-gray-500 text-lg disabled:opacity-30"
          >
            −
          </button>
          <span className="w-6 text-center">{quantity}</span>
          <button
            onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
            disabled={!selected}
            className="h-10 w-10 border-2 border-gray-500 text-lg disabled:opacity-30"
          >
            +
          </button>
        </div>
      </div>

      {/* Add to cart */}
      <button
        onClick={addToCart}
        disabled={!selected || adding}
        className="w-full bg-gold py-3 font-bold text-ink shadow-hard disabled:cursor-not-allowed disabled:opacity-40"
      >
        {adding ? "Adding..." : selected ? "Add to cart" : "Select a size"}
      </button>

      {message && (
        <p className={`text-sm ${isError ? "text-red-400" : "text-green-400"}`}>
          {message}{" "}
          {!isError && (
            <Link href="/cart" className="underline">
              View cart
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
