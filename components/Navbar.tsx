"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session, SupabaseClient } from "@supabase/supabase-js";

// The browser Supabase library is big (about 67 KB). It is loaded just after the
// page is shown, instead of being part of the first download of every page.
let clientPromise: Promise<SupabaseClient> | null = null;
function getClient(): Promise<SupabaseClient> {
  clientPromise ??= import("@/lib/supabase/client").then((module) =>
    module.createClient(),
  );
  return clientPromise;
}

export default function Navbar() {
  const pathname = usePathname();
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const loggedIn = userId !== null;

  // Who is logged in. This reads the session saved in the browser, so it
  // does not need a trip to the server on every page.
  useEffect(() => {
    let stopped = false;
    let unsubscribe = () => {};

    function apply(session: Session | null) {
      if (stopped) return;
      const user = session?.user ?? null;
      const fullName = (
        user?.user_metadata?.full_name as string | undefined
      )?.trim();
      setUserId(user?.id ?? null);
      setUserName(
        fullName
          ? fullName.split(" ")[0]
          : (user?.email?.split("@")[0] ?? null),
      );
      setChecked(true);
    }

    getClient().then((supabase) => {
      if (stopped) return;
      supabase.auth.getSession().then(({ data }) => apply(data.session));
      const { data: listener } = supabase.auth.onAuthStateChange(
        (_event, session) => apply(session),
      );
      unsubscribe = () => listener.subscription.unsubscribe();
    });

    return () => {
      stopped = true;
      unsubscribe();
    };
  }, []);

  const loadCartCount = useCallback(async () => {
    if (!userId) {
      setCartCount(0);
      return;
    }

    const supabase = await getClient();
    const { data } = await supabase
      .from("cart_items")
      .select("quantity")
      .eq("user_id", userId);

    setCartCount((data ?? []).reduce((sum, row) => sum + row.quantity, 0));
  }, [userId]);

  // Count the cart when someone logs in or out
  useEffect(() => {
    loadCartCount();
  }, [loadCartCount]);

  // The cart is emptied when an order is placed
  const afterOrder = pathname.startsWith("/order-success");
  useEffect(() => {
    if (afterOrder) loadCartCount();
  }, [afterOrder, loadCartCount]);

  // Count again when something is added to or removed from the cart
  useEffect(() => {
    window.addEventListener("cart-updated", loadCartCount);
    return () => window.removeEventListener("cart-updated", loadCartCount);
  }, [loadCartCount]);

  const initial = userName ? userName.charAt(0).toUpperCase() : "";

  const links = [
    { href: "/shop", label: "Shop", showCount: false },
    { href: "/cart", label: "Cart", showCount: true },
    ...(loggedIn
      ? [{ href: "/orders", label: "Orders", showCount: false }]
      : []),
  ];

  const linkItems = links.map((link) => (
    <Link
      key={link.href}
      href={link.href}
      className="nav-link flex items-center justify-center hover:text-gold sm:justify-start"
    >
      {link.label}
      {link.showCount && cartCount > 0 && (
        <span
          key={cartCount}
          className="badge-pop ml-2 rounded-full bg-gold px-2 text-sm font-bold text-ink"
        >
          {cartCount}
        </span>
      )}
    </Link>
  ));

  return (
    <header>
      <nav className="bg-ink">
        <div className="mx-auto max-w-6xl px-4 py-3 sm:px-8 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Link
              href="/"
              className="font-display text-xl text-paper hover:text-gold sm:text-2xl"
            >
              Sneaker Store
            </Link>

            <div className="flex min-h-9 items-center gap-x-4 sm:gap-x-6">
              {/* Links: computer only */}
              <div className="hidden items-center gap-x-6 sm:flex">
                {linkItems}
              </div>

              {checked && loggedIn && (
                <Link
                  href="/profile"
                  title="My profile"
                  className="flex items-center gap-2 hover:text-gold"
                >
                  <span className="flex h-9 w-9 items-center justify-center border-2 border-paper bg-gold font-display text-ink">
                    {initial}
                  </span>
                  <span className="hidden max-w-[8rem] truncate sm:inline">
                    {userName}
                  </span>
                </Link>
              )}

              {checked && !loggedIn && (
                <>
                  <Link href="/login" className="nav-link hover:text-gold">
                    Login
                  </Link>
                  <Link
                    href="/register"
                    className="bg-gold px-3 py-1 font-bold text-ink shadow-hard"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Links: phone only, evenly spaced on their own row */}
          <div className="mt-3 grid auto-cols-fr grid-flow-col border-t-2 border-paper/20 pt-3 text-center sm:hidden">
            {linkItems}
          </div>
        </div>
      </nav>

      {/* Track-jacket stripes */}
      <div aria-hidden="true">
        <div className="h-1 bg-signal" />
        <div className="h-1 bg-paper" />
        <div className="h-1 bg-gold" />
      </div>
    </header>
  );
}
