// Reads of the public product list, remembered for a short time.
//
// Without this, every visit to the shop, a product or the home page asks the
// database again. With it, the answer is reused for about a minute, so pages
// open straight away. Prices and stock can be up to about a minute old on
// screen. Checkout always checks the real stock again.

import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export type CatalogProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  gender: string;
  description: string | null;
  price: number;
  discount_price: number | null;
  images: string[];
  rating: number;
  color_images: Record<string, string | string[]> | null;
  sales_count: number | null;
  is_featured: boolean | null;
};

export type CatalogVariant = {
  id: string;
  size: number;
  color: string;
  stock: number;
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getProducts(): Promise<CatalogProduct[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("name", { ascending: true });

  if (error) throw new Error(error.message);
  return (data ?? []) as CatalogProduct[];
}

export async function getFeaturedProducts(): Promise<CatalogProduct[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products");

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .eq("is_featured", true)
    .order("rating", { ascending: false })
    .limit(8);

  if (error) throw new Error(error.message);
  return (data ?? []) as CatalogProduct[];
}

export async function getProduct(
  id: string,
): Promise<{ product: CatalogProduct; variants: CatalogVariant[] } | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("products", `product-${id}`);

  if (!UUID_PATTERN.test(id)) return null;

  const supabase = createPublicClient();

  // Ask for the product and its sizes at the same time
  const [productResult, variantsResult] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("product_variants")
      .select("id, size, color, stock, restock_at, restocked_at")
      .eq("product_id", id),
  ]);

  if (productResult.error) throw new Error(productResult.error.message);
  if (variantsResult.error) throw new Error(variantsResult.error.message);
  if (!productResult.data) return null;

  return {
    product: productResult.data as CatalogProduct,
    variants: (variantsResult.data ?? []) as CatalogVariant[],
  };
}
