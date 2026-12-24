// The product search the shoe-finder assistant can use.
//
// The assistant never touches the database itself. It asks for a search, this
// file checks the request, reads the public product list (the same data the
// shop page shows) and sends back real products with real prices.

export const CATEGORIES = [
  "Running",
  "Casual",
  "Basketball",
  "Training",
] as const;
export const GENDERS = ["Men", "Women", "Unisex", "Kids"] as const;
export const COLORS = ["Black", "White"] as const;
export const SORTS = [
  "bestseller",
  "price_asc",
  "price_desc",
  "discount",
  "rating",
] as const;

export const MIN_SIZE = 6;
export const MAX_SIZE = 11;
export const MAX_RESULTS = 5;

export type SearchInput = {
  category?: string;
  gender?: string;
  min_price?: number;
  max_price?: number;
  color?: string;
  size?: number;
  on_sale?: boolean;
  sort?: (typeof SORTS)[number];
  limit: number;
};

export type ChatProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  gender: string;
  price: number;
  original_price: number | null;
  discount_percent: number;
  rating: number;
  colors: string[];
  sizes_in_stock: number[];
  image: string | null;
  url: string;
};

export const SEARCH_TOOL = {
  name: "search_products",
  description:
    "Search the store's sneakers. Returns real products with real prices in rupees (GST included), colors, UK sizes in stock and a link. Call this before recommending any shoe. All fields are optional.",
  input_schema: {
    type: "object",
    properties: {
      category: {
        type: "string",
        enum: [...CATEGORIES],
        description: "Type of shoe",
      },
      gender: {
        type: "string",
        enum: [...GENDERS],
        description:
          "Who the shoe is for. Men and Women also include Unisex shoes.",
      },
      min_price: { type: "integer", description: "Lowest price in rupees" },
      max_price: { type: "integer", description: "Highest price in rupees" },
      color: { type: "string", enum: [...COLORS] },
      size: {
        type: "integer",
        description: `UK size, from ${MIN_SIZE} to ${MAX_SIZE}. Only shoes in stock in this size are returned.`,
      },
      on_sale: {
        type: "boolean",
        description: "Only shoes that currently have a discount",
      },
      sort: {
        type: "string",
        enum: [...SORTS],
        description: "Default is bestseller",
      },
      limit: {
        type: "integer",
        description: `How many shoes to return, 1 to ${MAX_RESULTS}`,
      },
    },
  },
};

function pickOption<T extends string>(
  value: unknown,
  options: readonly T[],
): T | undefined {
  if (typeof value !== "string") return undefined;
  const wanted = value.trim().toLowerCase();
  return options.find((option) => option.toLowerCase() === wanted);
}

function pickNumber(
  value: unknown,
  min: number,
  max: number,
): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  return Math.min(Math.max(Math.round(value), min), max);
}

/** Cleans whatever the assistant sent. Unknown values are dropped, numbers are clamped. */
export function sanitizeSearchInput(raw: unknown): SearchInput {
  const input =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};

  const size = pickNumber(input.size, MIN_SIZE, MAX_SIZE);

  return {
    category: pickOption(input.category, CATEGORIES),
    gender: pickOption(input.gender, GENDERS),
    min_price: pickNumber(input.min_price, 0, 1_000_000),
    max_price: pickNumber(input.max_price, 0, 1_000_000),
    color: pickOption(input.color, COLORS),
    size: typeof input.size === "number" ? size : undefined,
    on_sale: input.on_sale === true ? true : undefined,
    sort: pickOption(input.sort, SORTS),
    limit: pickNumber(input.limit, 1, MAX_RESULTS) ?? 4,
  };
}

type ProductRow = {
  id: string;
  name: string;
  brand: string;
  category: string;
  gender: string;
  price: number;
  discount_price: number | null;
  rating: number | null;
  sales_count: number | null;
  images: string[] | null;
};

type VariantRow = {
  product_id: string;
  size: number;
  color: string;
  stock: number;
};

type QueryResult<T> = PromiseLike<{
  data: T[] | null;
  error: { message: string } | null;
}>;

/** The few database calls the search needs (so tests can stand in for Supabase) */
export type SearchClient = {
  from: (table: string) => {
    select: (columns: string) => {
      limit: (count: number) => QueryResult<ProductRow & VariantRow>;
      gt: (
        column: string,
        value: number,
      ) => { limit: (count: number) => QueryResult<ProductRow & VariantRow> };
    };
  };
};

const finalPrice = (p: { price: number; discount_price: number | null }) =>
  p.discount_price ?? p.price;

export async function searchProducts(
  client: unknown,
  rawInput: unknown,
): Promise<{ summary: string; cards: ChatProduct[] }> {
  const supabase = client as SearchClient;
  const input = sanitizeSearchInput(rawInput);

  const productsResult = await supabase
    .from("products")
    .select(
      "id, name, brand, category, gender, price, discount_price, rating, sales_count, images",
    )
    .limit(200);
  if (productsResult.error) throw new Error(productsResult.error.message);

  const variantsResult = await supabase
    .from("product_variants")
    .select("product_id, size, color, stock")
    .gt("stock", 0)
    .limit(5000);
  if (variantsResult.error) throw new Error(variantsResult.error.message);

  const products = (productsResult.data ?? []) as unknown as ProductRow[];
  const variants = (variantsResult.data ?? []) as unknown as VariantRow[];

  const stockByProduct = new Map<string, VariantRow[]>();
  for (const variant of variants) {
    const list = stockByProduct.get(variant.product_id) ?? [];
    list.push(variant);
    stockByProduct.set(variant.product_id, list);
  }

  let matches = products.filter((p) => {
    if (input.category && p.category !== input.category) return false;

    if (input.gender === "Kids") {
      if (p.gender !== "Kids") return false;
    } else if (
      input.gender &&
      p.gender !== input.gender &&
      p.gender !== "Unisex"
    ) {
      return false;
    }

    const price = finalPrice(p);
    if (input.min_price !== undefined && price < input.min_price) return false;
    if (input.max_price !== undefined && price > input.max_price) return false;
    if (input.on_sale && p.discount_price === null) return false;

    const stock = stockByProduct.get(p.id) ?? [];
    if (stock.length === 0) return false;
    if (input.color && !stock.some((v) => v.color === input.color))
      return false;
    if (input.size !== undefined && !stock.some((v) => v.size === input.size))
      return false;
    if (
      input.color &&
      input.size !== undefined &&
      !stock.some((v) => v.color === input.color && v.size === input.size)
    ) {
      return false;
    }

    return true;
  });

  const discountShare = (p: ProductRow) =>
    p.discount_price ? (p.price - p.discount_price) / p.price : 0;

  switch (input.sort ?? "bestseller") {
    case "price_asc":
      matches = matches.sort((a, b) => finalPrice(a) - finalPrice(b));
      break;
    case "price_desc":
      matches = matches.sort((a, b) => finalPrice(b) - finalPrice(a));
      break;
    case "discount":
      matches = matches.sort((a, b) => discountShare(b) - discountShare(a));
      break;
    case "rating":
      matches = matches.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      break;
    default:
      matches = matches.sort(
        (a, b) => (b.sales_count ?? 0) - (a.sales_count ?? 0),
      );
  }

  const cards: ChatProduct[] = matches.slice(0, input.limit).map((p) => {
    const stock = stockByProduct.get(p.id) ?? [];
    return {
      id: p.id,
      name: p.name,
      brand: p.brand,
      category: p.category,
      gender: p.gender,
      price: finalPrice(p),
      original_price: p.discount_price !== null ? p.price : null,
      discount_percent: Math.round(discountShare(p) * 100),
      rating: p.rating ?? 0,
      colors: Array.from(new Set(stock.map((v) => v.color))).sort(),
      sizes_in_stock: Array.from(new Set(stock.map((v) => v.size))).sort(
        (a, b) => a - b,
      ),
      image: p.images && p.images.length > 0 ? p.images[0] : null,
      url: `/product/${p.id}`,
    };
  });

  const summary =
    cards.length === 0
      ? JSON.stringify({
          found: 0,
          message: "No sneakers match these filters.",
        })
      : JSON.stringify({
          found: cards.length,
          products: cards.map((c) => ({
            name: c.name,
            brand: c.brand,
            category: c.category,
            gender: c.gender,
            price_rupees: c.price,
            original_price_rupees: c.original_price,
            discount_percent: c.discount_percent,
            rating: c.rating,
            colors: c.colors,
            uk_sizes_in_stock: c.sizes_in_stock,
          })),
        });

  return { summary, cards };
}
