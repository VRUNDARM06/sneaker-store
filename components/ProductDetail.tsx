"use client";

import { useState, ViewTransition } from "react";
import ProductImage from "@/components/ProductImage";
import ProductOptions from "@/components/ProductOptions";

type Variant = {
  id: string;
  size: number;
  color: string;
  stock: number;
};

type Product = {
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
};

export default function ProductDetail({
  product,
  variants,
}: {
  product: Product;
  variants: Variant[];
}) {
  const colors = Array.from(new Set(variants.map((v) => v.color)));
  const [color, setColor] = useState(colors[0] ?? "");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);

  // Photos for the chosen color (a single photo or a list), or the default photos
  const raw = product.color_images?.[color];
  const allImages = Array.isArray(raw) ? raw : raw ? [raw] : product.images;

  // Leave out any photo that could not be loaded
  const images = allImages.filter((url) => !failed.includes(url));
  const mainImage = images[selectedIndex] ?? images[0];

  const isWhiteColor = color.toLowerCase().includes("white");
  const isMainWhite =
    isWhiteColor || (mainImage ?? "").toLowerCase().includes("white");

  function changeColor(c: string) {
    setColor(c);
    setSelectedIndex(0);
  }

  function markFailed(url: string) {
    setFailed((previous) =>
      previous.includes(url) ? previous : [...previous, url],
    );
  }

  const finalPrice = product.discount_price ?? product.price;
  const hasDiscount = product.discount_price !== null;

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div>
        <div
          className={`border-2 border-paper shadow-hard ${
            isMainWhite ? "bg-[#efe8dc]" : "bg-[#ffffff]"
          }`}
        >
          {mainImage ? (
            <ViewTransition
              name={`sneaker-image-${product.id}`}
              share="sneaker-morph"
            >
              <div className="relative aspect-[4/3] w-full">
                <ProductImage
                  key={mainImage}
                  src={mainImage}
                  alt={`${product.name} in ${color}`}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  eager
                  tone={isMainWhite ? "beige" : "white"}
                  onError={() => markFailed(mainImage)}
                  className="object-contain"
                />
              </div>
            </ViewTransition>
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center text-ink">
              No photo yet
            </div>
          )}
        </div>

        {images.length > 1 && (
          <div className="mt-6 flex flex-wrap gap-3">
            {images.map((url, index) => {
              const isThumbWhite =
                isWhiteColor || url.toLowerCase().includes("white");

              return (
                <button
                  key={url}
                  type="button"
                  onClick={() => setSelectedIndex(index)}
                  className={`relative h-16 w-20 overflow-hidden border-2 hover:-translate-y-1 hover:border-gold ${
                    isThumbWhite ? "bg-[#efe8dc]" : "bg-[#ffffff]"
                  } ${
                    index === selectedIndex ? "border-gold" : "border-gray-500"
                  }`}
                >
                  <ProductImage
                    src={url}
                    alt={`${product.name} view ${index + 1}`}
                    sizes="80px"
                    tone={isThumbWhite ? "beige" : "white"}
                    onError={() => markFailed(url)}
                    className="object-contain"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="rise anim-d1">
        <p className="text-gray-300">{product.brand}</p>
        <h1 className="mt-1 text-4xl">{product.name}</h1>

        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <span className="border-2 border-paper px-2">{product.category}</span>
          <span className="border-2 border-paper px-2">{product.gender}</span>
          <span>★ {product.rating}</span>
        </div>

        <div className="mt-6 flex items-baseline gap-3">
          <span className="font-display text-3xl">
            ₹{finalPrice.toLocaleString("en-IN")}
          </span>
          {hasDiscount && (
            <span className="text-lg text-gray-400 line-through">
              ₹{product.price.toLocaleString("en-IN")}
            </span>
          )}
        </div>

        <p className="mt-6 text-gray-300">{product.description}</p>

        <ProductOptions
          variants={variants}
          color={color}
          onColorChange={changeColor}
        />
      </div>
    </div>
  );
}
