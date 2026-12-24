import Image from "next/image";

// Photos stored in our own Supabase project are resized and compressed by
// Next.js before they reach the browser. Anything else (for example the grey
// placeholder pictures) is shown as it is.
const OPTIMIZED_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();

function shouldOptimize(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    return OPTIMIZED_HOST !== "" && new URL(src).hostname === OPTIMIZED_HOST;
  } catch {
    return false;
  }
}

type Props = {
  src: string;
  alt: string;
  /** How wide the picture is shown, so the browser downloads the right size */
  sizes: string;
  className?: string;
  /** Load straight away (for pictures at the top of the page) */
  eager?: boolean;
  /** The picture most likely to be the biggest thing on the screen: fetch it before everything else */
  highPriority?: boolean;
  /** Opaque white for dark/colored shoes, beige for white shoes */
  tone?: "white" | "beige";
  onError?: () => void;
};

/** Place it inside a box with `relative` and a fixed size or aspect ratio */
export default function ProductImage({
  src,
  alt,
  sizes,
  className,
  eager,
  highPriority,
  tone,
  onError,
}: Props) {
  const resolvedTone =
    tone ?? (src.toLowerCase().includes("white") ? "beige" : "white");

  const toneClasses =
    resolvedTone === "beige"
      ? "bg-[#efe8dc]"
      : "bg-[#ffffff] brightness-[1.08] contrast-[1.08]";

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized={!shouldOptimize(src)}
      loading={eager || highPriority ? "eager" : "lazy"}
      fetchPriority={highPriority ? "high" : undefined}
      onError={onError}
      className={`${toneClasses} ${className ?? ""}`}
    />
  );
}
