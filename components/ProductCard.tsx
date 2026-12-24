import Link from "next/link";
import ProductImage from "@/components/ProductImage";

type Product = {
  id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  discount_price: number | null;
  images: string[];
  rating: number;
};

export default function ProductCard({
  product,
  eager = false,
  priority = false,
}: {
  product: Product;
  /** Load the photo straight away (for the first cards on a page) */
  eager?: boolean;
  /** Fetch the photo before everything else (for the first row, where the biggest picture is) */
  priority?: boolean;
}) {
  const finalPrice = product.discount_price ?? product.price;
  const hasDiscount = product.discount_price !== null;
  const percentOff = hasDiscount
    ? Math.round(((product.price - finalPrice) / product.price) * 100)
    : 0;

  const firstImage = product.images[0] ?? "";
  const isWhiteShoe =
    firstImage.toLowerCase().includes("white") ||
    product.name.toLowerCase().includes("white");

  return (
    <Link
      href={`/product/${product.id}`}
      className="card block border-2 border-ink bg-paper text-ink shadow-hard"
    >
      <div
        className={`relative aspect-[4/3] overflow-hidden border-b-2 border-ink ${
          isWhiteShoe ? "bg-[#efe8dc]" : "bg-[#ffffff]"
        }`}
      >
        {firstImage && (
          <ProductImage
            src={firstImage}
            alt={product.name}
            sizes="(min-width: 1024px) 25vw, 50vw"
            eager={eager}
            highPriority={priority}
            tone={isWhiteShoe ? "beige" : "white"}
            className="object-contain"
          />
        )}
        {hasDiscount && (
          <span className="absolute left-0 top-2 z-10 -rotate-3 border-2 border-ink bg-[#b3261e] px-1.5 py-0.5 text-xs font-bold text-paper sm:top-3 sm:px-2 sm:py-1 sm:text-sm">
            {percentOff}% off
          </span>
        )}
      </div>

      <div className="p-3 sm:p-4">
        <p className="truncate text-xs text-ink/70 sm:text-sm">
          {product.brand}
        </p>
        <h2 className="font-display text-base leading-tight sm:text-lg">
          {product.name}
        </h2>

        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 sm:mt-3">
          <span className="font-display text-lg sm:text-xl">
            ₹{finalPrice.toLocaleString("en-IN")}
          </span>
          {hasDiscount && (
            <span className="text-xs text-ink/75 line-through sm:text-sm">
              ₹{product.price.toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs sm:mt-3 sm:text-sm">
          <span className="border-2 border-ink px-1.5 sm:px-2">
            {product.category}
          </span>
          <span>★ {product.rating}</span>
        </div>
      </div>
    </Link>
  );
}
