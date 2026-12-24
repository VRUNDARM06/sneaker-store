import { Suspense } from "react";
import ShopGrid from "@/components/ShopGrid";
import { getProducts } from "@/lib/catalog";

function Skeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4"
    >
      {Array.from({ length: 8 }).map((_, index) => (
        <div
          key={index}
          className="h-72 animate-pulse border-2 border-gray-600 bg-ink/50"
        />
      ))}
    </div>
  );
}

async function Products() {
  let products: Awaited<ReturnType<typeof getProducts>>;
  try {
    products = await getProducts();
  } catch {
    return (
      <p className="text-red-400">
        Could not load the products. Please refresh the page.
      </p>
    );
  }

  return <ShopGrid products={products} />;
}

export default function ShopPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <h1 className="mb-8 text-4xl">Shop Sneakers</h1>
      <Suspense fallback={<Skeleton />}>
        <Products />
      </Suspense>
    </main>
  );
}
