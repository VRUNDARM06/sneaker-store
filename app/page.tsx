import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import ProductCard from "@/components/ProductCard";

async function FeaturedProducts() {
  await connection();

  const supabase = await createClient();
  const { data: products, error } = await supabase
    .from("products")
    .select("*")
    .eq("is_featured", true)
    .order("rating", { ascending: false })
    .limit(8);

  if (error) {
    return (
      <p className="text-red-400">Could not load products: {error.message}</p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4">
      {products?.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <main>
      <section className="relative overflow-hidden border-b-4 border-paper">
        {/* Diagonal track stripes */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-6 top-0 hidden h-full w-48 md:block"
        >
          <div className="stripe-in absolute right-0 top-0 h-full w-10 -skew-x-12 bg-gold" />
          <div className="stripe-in anim-d1 absolute right-14 top-0 h-full w-10 -skew-x-12 bg-paper" />
          <div className="stripe-in anim-d2 absolute right-28 top-0 h-full w-10 -skew-x-12 bg-signal" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 py-16 sm:px-8 md:py-28">
          <h1 className="max-w-2xl text-5xl md:text-7xl">
            Lace up like it’s 1985.
          </h1>
          <p className="rise anim-d1 mt-8 max-w-md text-lg text-gray-300">
            Running, court and everyday sneakers in UK sizes 6 to 11, in black
            and white.
          </p>
          <div className="rise anim-d2 mt-10 flex flex-wrap gap-4">
            <Link
              href="/shop"
              className="bg-gold px-6 py-3 font-bold text-ink shadow-hard"
            >
              Shop sneakers
            </Link>
            <Link
              href="/orders"
              className="border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
            >
              My orders
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14 sm:px-8">
        <h2 className="mb-8 text-3xl">Featured pairs</h2>
        <Suspense
          fallback={<p className="text-gray-400">Loading sneakers...</p>}
        >
          <FeaturedProducts />
        </Suspense>
      </section>

      <section className="border-t-4 border-paper bg-ink">
        <p className="mx-auto max-w-6xl px-6 py-6 text-gray-300 sm:px-8">
          Pay with card, UPI, QR code, net banking, wallet or cash on delivery.
        </p>
      </section>
    </main>
  );
}
