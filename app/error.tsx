"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Errors are recorded in the browser console. A tracking service can be added later.
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-2xl px-6 py-20 text-center">
      <h1 className="text-4xl">Something went wrong</h1>
      <p className="mt-4 text-gray-300">
        An unexpected error stopped this page from loading. Your cart and orders
        are safe.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-4">
        <button
          onClick={() => reset()}
          className="bg-gold px-6 py-3 font-bold text-ink shadow-hard"
        >
          Try again
        </button>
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
