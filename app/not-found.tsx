import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-20 text-center">
      <p className="rise font-display text-8xl text-gold">404</p>
      <h1 className="mt-4 text-4xl">Page not found</h1>
      <p className="mt-4 text-gray-300">
        We could not find the page you were looking for. It may have moved, or
        the address may be wrong.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <Link
          href="/shop"
          className="bg-gold px-6 py-3 font-bold text-ink shadow-hard"
        >
          Go to the shop
        </Link>
        <Link
          href="/"
          className="border-2 border-paper px-6 py-3 font-bold hover:bg-paper hover:text-ink"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}
