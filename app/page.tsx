import { Suspense } from "react";
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import { getFeaturedProducts } from "@/lib/catalog";

async function FeaturedProducts() {
  let products: Awaited<ReturnType<typeof getFeaturedProducts>>;
  try {
    products = await getFeaturedProducts();
  } catch {
    return (
      <p className="text-red-400">
        Could not load the products. Please refresh the page.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4">
      {products.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          eager={index < 4}
          priority={index < 2}
        />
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

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-8">
        <h2 className="mb-8 text-3xl">Featured pairs</h2>
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4"
            >
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className="h-72 animate-pulse border-2 border-gray-600 bg-ink/50"
                />
              ))}
            </div>
          }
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
