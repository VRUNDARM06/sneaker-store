import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import ShopGrid from "@/components/ShopGrid";

async function Products() {
  await connection();

  const supabase = await createClient();

  const { data: products, error } = await supabase
    .from("products")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    return (
      <p className="text-red-400">Could not load products: {error.message}</p>
    );
  }

  return <ShopGrid products={products ?? []} />;
}

export default function ShopPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-8">
      <h1 className="mb-8 text-4xl">Shop Sneakers</h1>
      <Suspense fallback={<p className="text-gray-400">Loading sneakers...</p>}>
        <Products />
      </Suspense>
    </main>
  );
}
