import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductDetail from "@/components/ProductDetail";
import { getProduct } from "@/lib/catalog";

async function ProductLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let data: Awaited<ReturnType<typeof getProduct>>;
  try {
    data = await getProduct(id);
  } catch {
    return (
      <p className="text-red-400">
        Could not load this product. Please refresh the page.
      </p>
    );
  }

  if (!data) {
    notFound();
  }

  return <ProductDetail product={data.product} variants={data.variants} />;
}

export default function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <main className="mx-auto max-w-6xl px-6 py-10 sm:px-8">
      <Link
        href="/shop"
        className="mb-6 inline-block text-gray-300 hover:text-gold"
      >
        Back to shop
      </Link>
      <Suspense
        fallback={
          <div aria-hidden="true" className="grid gap-10 md:grid-cols-2">
            <div className="aspect-[4/3] animate-pulse border-2 border-gray-600 bg-ink/50" />
            <div className="space-y-4">
              <div className="h-6 w-1/3 animate-pulse bg-ink/50" />
              <div className="h-10 w-2/3 animate-pulse bg-ink/50" />
              <div className="h-24 animate-pulse bg-ink/50" />
            </div>
          </div>
        }
      >
        <ProductLoader params={params} />
      </Suspense>
    </main>
  );
}
