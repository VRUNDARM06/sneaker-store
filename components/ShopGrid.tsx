"use client";

import { useMemo, useState } from "react";
import ProductCard from "@/components/ProductCard";

type Product = {
  id: string;
  name: string;
  brand: string;
  category: string;
  gender?: string;
  price: number;
  discount_price: number | null;
  images: string[];
  rating: number;
  sales_count: number | null;
};

const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "discount", label: "Highest discount" },
  { id: "bestseller", label: "Bestseller" },
] as const;

type SortId = (typeof SORTS)[number]["id"];

function finalPrice(p: Product) {
  return p.discount_price ?? p.price;
}

function discountShare(p: Product) {
  return p.discount_price ? (p.price - p.discount_price) / p.price : 0;
}

export default function ShopGrid({ products }: { products: Product[] }) {
  const [sort, setSort] = useState<SortId>("featured");
  const [category, setCategory] = useState("All");

  const categories = useMemo(
    () => [
      "All",
      ...Array.from(new Set(products.map((p) => p.category))).sort(),
    ],
    [products],
  );

  const visible = useMemo(() => {
    const list = products.filter(
      (p) => category === "All" || p.category === category,
    );

    switch (sort) {
      case "price-asc":
        return list.sort((a, b) => finalPrice(a) - finalPrice(b));
      case "price-desc":
        return list.sort((a, b) => finalPrice(b) - finalPrice(a));
      case "discount":
        return list.sort(
          (a, b) =>
            discountShare(b) - discountShare(a) ||
            finalPrice(a) - finalPrice(b),
        );
      case "bestseller":
        return list.sort((a, b) => (b.sales_count ?? 0) - (a.sales_count ?? 0));
      default:
        return list;
    }
  }, [products, sort, category]);

  return (
    <div>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`border-2 px-3 py-1 font-bold ${
                category === c
                  ? "border-paper bg-paper text-ink"
                  : "border-gray-500 text-gray-300 hover:border-paper"
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <label className="block sm:w-60">
          <span className="mb-1 block font-bold">Sort by</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortId)}
            className="w-full border-2 border-paper bg-ink px-3 py-2 text-paper"
          >
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p role="status" className="mb-6 text-gray-300">
        {visible.length} {visible.length === 1 ? "sneaker" : "sneakers"}
      </p>

      {visible.length === 0 ? (
        <div>
          <p className="mb-4 text-gray-300">No sneakers match this filter.</p>
          <button
            onClick={() => setCategory("All")}
            className="bg-gold px-5 py-2 font-bold text-ink shadow-hard"
          >
            Show all sneakers
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4">
          {visible.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              eager={index < 4}
              priority={index < 2}
            />
          ))}
        </div>
      )}
    </div>
  );
}
