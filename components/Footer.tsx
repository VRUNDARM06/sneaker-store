import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-16">
      {/* Track-jacket stripes */}
      <div aria-hidden="true">
        <div className="h-1 bg-signal" />
        <div className="h-1 bg-paper" />
        <div className="h-1 bg-gold" />
      </div>
      <div className="bg-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-gray-300 sm:px-8">
          <p>Sneaker Store. A practice project: payments are simulated.</p>
          <div className="flex gap-6">
            <Link href="/privacy" className="nav-link hover:text-gold">
              Privacy policy
            </Link>
            <Link href="/terms" className="nav-link hover:text-gold">
              Terms
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
