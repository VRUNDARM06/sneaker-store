import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ProductDetail from "@/components/ProductDetail";

async function ProductLoader({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const supabase = await createClient();

  const { data: product } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .single();

  if (!product) {
    notFound();
  }

  const { data: variants } = await supabase
    .from("product_variants")
    .select("id, size, color, stock")
    .eq("product_id", id);

  return <ProductDetail product={product} variants={variants ?? []} />;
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
      <Suspense fallback={<p className="text-gray-400">Loading...</p>}>
        <ProductLoader params={params} />
      </Suspense>
    </main>
  );
}
