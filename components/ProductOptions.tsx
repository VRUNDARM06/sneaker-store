"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// What to say when a sold-out size has no restock date in the database yet.
// (Normally the database writes the date by itself: 2 days after the size sells out.)
// Set it to null to just say "out of stock".
const RESTOCK_DAYS: number | null = 2;

// How long "back in stock!" is shown after a size has been restocked
const JUST_RESTOCKED_HOURS = 48;

type Variant = {
  id: string;
  size: number;
  color: string;
  stock: number;
  restock_at?: string | null;
  restocked_at?: string | null;
};

type Props = {
  variants: Variant[];
  color: string;
  onColorChange: (color: string) => void;
};

function outOfStockText(v: Variant, now: number): string {
  if (v.restock_at) {
    const due = Date.parse(v.restock_at);
    if (due > now) {
      const day = new Date(due).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      return `UK ${v.size} is out of stock. Back in stock by ${day}.`;
    }
    return `UK ${v.size} is being restocked right now. Check again in a moment.`;
  }

  const back =
    RESTOCK_DAYS === null
      ? ""
      : ` Back in stock within ${RESTOCK_DAYS} ${RESTOCK_DAYS === 1 ? "day" : "days"}.`;
  return `UK ${v.size} is out of stock.${back}`;
}

export default function ProductOptions({
  variants: shownVariants,
  color,
  onColorChange,
}: Props) {
  const router = useRouter();
  const [now] = useState(() => Date.now());

  // Sizes that were restocked while this page was open replace the ones it was given
  const [updates, setUpdates] = useState<Record<string, Variant>>({});
  const variants = shownVariants.map((v) => updates[v.id] ?? v);
  const colors = Array.from(new Set(variants.map((v) => v.color)));

  // A sold-out size whose restock time has passed: ask for the restock now, then show the new stock.
  // (The database also does this by itself every 10 minutes.)
  const dueKey = shownVariants
    .filter(
      (v) => v.stock <= 0 && v.restock_at && Date.parse(v.restock_at) <= now,
    )
    .map((v) => v.id)
    .join(",");

  useEffect(() => {
    if (!dueKey) return;
    let stopped = false;

    (async () => {
      const supabase = createClient();
      await supabase.rpc("restock_due_variants");
      const { data } = await supabase
        .from("product_variants")
        .select("id, size, color, stock, restock_at, restocked_at")
        .in("id", dueKey.split(","));
      if (stopped || !data) return;
      setUpdates((previous) => ({
        ...previous,
        ...Object.fromEntries((data as Variant[]).map((v) => [v.id, v])),
      }));
    })();

    return () => {
      stopped = true;
    };
  }, [dueKey]);

  const [size, setSize] = useState<number | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [adding, setAdding] = useState(false);

  const sizesForColor = variants
    .filter((v) => v.color === color)
    .sort((a, b) => a.size - b.size);

  const selected = sizesForColor.find((v) => v.size === size) ?? null;
  const soldOut = selected !== null && selected.stock <= 0;
  const canBuy = selected !== null && !soldOut;
  const maxQuantity = canBuy ? Math.min(selected.stock, 10) : 1;
  const anySoldOut = sizesForColor.some((v) => v.stock <= 0);
  const justRestocked =
    canBuy &&
    !!selected.restocked_at &&
    now - Date.parse(selected.restocked_at) <
      JUST_RESTOCKED_HOURS * 3600 * 1000;

  function chooseColor(c: string) {
    onColorChange(c);
    setSize(null);
    setQuantity(1);
    setMessage("");
  }

  // A sold-out size can still be chosen, so the customer sees why it cannot be bought
  function chooseSize(s: number) {
    setSize(s);
    setQuantity(1);
    setMessage("");
  }

  async function addToCart() {
    if (!selected || selected.stock <= 0) return;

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
          {sizesForColor.map((v) => {
            const out = v.stock <= 0;
            const chosen = v.size === size;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => chooseSize(v.size)}
                aria-pressed={chosen}
                aria-label={out ? `UK ${v.size}, out of stock` : `UK ${v.size}`}
                className={`h-12 w-12 border-2 text-sm ${
                  out
                    ? chosen
                      ? "border-gold text-gold line-through"
                      : "border-gray-500 text-gray-400 line-through opacity-60 hover:border-gold"
                    : chosen
                      ? "border-paper bg-paper text-ink"
                      : "border-gray-500 text-gray-300 hover:border-paper"
                }`}
              >
                {v.size}
              </button>
            );
          })}
        </div>

        {soldOut && selected && (
          <p role="status" className="mt-3 text-sm font-bold text-gold">
            {outOfStockText(selected, now)}
          </p>
        )}

        {justRestocked && selected && (
          <p role="status" className="mt-3 text-sm font-bold text-green-400">
            UK {selected.size} is back in stock!
          </p>
        )}

        {canBuy && selected.stock <= 5 && (
          <p className="mt-2 text-sm text-gold">Only {selected.stock} left!</p>
        )}

        {anySoldOut && !soldOut && (
          <p className="mt-3 text-xs text-gray-400">
            Crossed-out sizes are sold out for now. Tap one to see when it is
            back.
          </p>
        )}
      </div>

      {/* Quantity */}
      <div>
        <p className="mb-2 font-bold">Quantity</p>
        <div className="flex items-center gap-4">
          <button
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={!canBuy}
            aria-label="Decrease quantity"
            className="h-10 w-10 border-2 border-gray-500 text-lg disabled:opacity-30"
          >
            −
          </button>
          <span className="w-6 text-center">{quantity}</span>
          <button
            onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
            disabled={!canBuy}
            aria-label="Increase quantity"
            className="h-10 w-10 border-2 border-gray-500 text-lg disabled:opacity-30"
          >
            +
          </button>
        </div>
      </div>

      {/* Add to cart */}
      <button
        onClick={addToCart}
        disabled={!canBuy || adding}
        className="w-full bg-gold py-3 font-bold text-ink shadow-hard disabled:cursor-not-allowed disabled:opacity-40"
      >
        {adding
          ? "Adding..."
          : soldOut
            ? "Out of stock"
            : selected
              ? "Add to cart"
              : "Select a size"}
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
