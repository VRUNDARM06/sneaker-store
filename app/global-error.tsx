"use client";

import "./globals.css";

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <main className="mx-auto max-w-2xl px-6 py-24 text-center">
          <h1 className="text-5xl">Something went wrong</h1>
          <p className="mt-4 text-gray-300">
            An unexpected error stopped the site from loading.
          </p>
          <button
            onClick={() => reset()}
            className="mt-8 bg-gold px-6 py-3 font-bold text-ink shadow-hard"
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
