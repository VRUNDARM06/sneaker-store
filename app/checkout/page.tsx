"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cityFor, isValidPincodeFormat } from "@/lib/pincode";
import { usePincodeLookup } from "@/lib/usePincodeLookup";
import { newUuid } from "@/lib/uuid";
import PaymentPopup, { type Method } from "@/components/PaymentPopup";

type CartRow = {
  id: string;
  quantity: number;
  product_variants: {
    size: number;
    color: string;
    products: {
      name: string;
      price: number;
      discount_price: number | null;
    };
  };
};

type SavedAddress = {
  id: string;
  full_name: string;
  phone: string;
  line: string;
  city: string;
  state: string;
  pincode: string;
  district: string | null;
  locality: string | null;
};

type AddressValues = {
  fullName: string;
  phone: string;
  line: string;
  city: string;
  state: string;
  pincode: string;
  district: string;
  locality: string;
};

const SAVED_COLUMNS =
  "id, full_name, phone, line, city, state, pincode, district, locality";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";
const lockedInputClass =
  "w-full cursor-not-allowed border-2 border-ink bg-ink/10 px-3 py-2 text-ink";
const optionClass = (selected: boolean) =>
  `w-full border-2 px-3 py-2 text-left text-sm ${
    selected
      ? "border-ink bg-ink text-paper"
      : "border-ink/40 bg-[#ffffff] text-ink hover:bg-gold/40"
  }`;

export default function CheckoutPage() {
  const router = useRouter();
  const [items, setItems] = useState<CartRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [firstOrder, setFirstOrder] = useState(false);

  // Address
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line, setLine] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [district, setDistrict] = useState("");
  const [locality, setLocality] = useState("");
  const [officeIndex, setOfficeIndex] = useState(0);
  const autoFilledRef = useRef(false);

  // Saved addresses
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedId, setSelectedId] = useState<string>("new");
  const [saveNew, setSaveNew] = useState(true);

  // PIN code lookup (runs only while a new address is being typed)
  const { state: pin, retry: retryPin } = usePincodeLookup(
    pincode,
    selectedId === "new",
  );
  const locked = selectedId === "new" && pin.status === "success";

  // Payment popup
  const [showPayment, setShowPayment] = useState(false);
  // Test payments (card, net banking, wallet, QR, Pay Later) are on or off in the database
  const [fakeEnabled, setFakeEnabled] = useState(false);
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);
  const placingRef = useRef(false);

  // One key for each payment attempt. Sending the same key again returns the
  // order that was already placed, so a repeated request can never create two.
  const orderKeyRef = useRef("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/login");
        return;
      }

      // First order? Then 10% off is applied automatically
      const { count } = await supabase
        .from("orders")
        .select("id", { count: "exact", head: true })
        .not("status", "in", "(cancelled,expired,payment_failed)")
        .eq("user_id", user.id);
      setFirstOrder((count ?? 0) === 0);

      const { data: fakeOn } = await supabase.rpc("fake_payments_enabled");
      setFakeEnabled(fakeOn === true);

      // Saved addresses, most recently used first
      const { data: saved } = await supabase
        .from("addresses")
        .select(SAVED_COLUMNS)
        .eq("user_id", user.id)
        .order("last_used_at", { ascending: false });

      const list = (saved ?? []) as SavedAddress[];
      setAddresses(list);
      if (list.length > 0) {
        const first = list[0];
        setSelectedId(first.id);
        setFullName(first.full_name);
        setPhone(first.phone);
        setLine(first.line);
        setCity(first.city);
        setState(first.state);
        setPincode(first.pincode);
        setDistrict(first.district ?? "");
        setLocality(first.locality ?? "");
      }

      const { data, error } = await supabase
        .from("cart_items")
        .select(
          "id, quantity, product_variants(size, color, products(name, price, discount_price))",
        )
        .eq("user_id", user.id);

      if (error) {
        setError(error.message);
      } else {
        setItems((data ?? []) as unknown as CartRow[]);
      }
      setLoading(false);
    }
    load();
  }, [router]);

  // Fill in the location fields when the PIN code lookup succeeds, and clear
  // them again when the PIN code is changed or becomes invalid.
  useEffect(() => {
    if (selectedId !== "new") return;

    if (pin.status === "success") {
      const index = pin.data.defaultOffice;
      const office = pin.data.offices[index];
      setOfficeIndex(index);
      setCity(cityFor(office));
      setState(office.state);
      setDistrict(office.district);
      setLocality(office.name);
      autoFilledRef.current = true;
    } else if (autoFilledRef.current) {
      setCity("");
      setState("");
      setDistrict("");
      setLocality("");
      setOfficeIndex(0);
      autoFilledRef.current = false;
    }
  }, [pin, selectedId]);

  function unitPrice(item: CartRow) {
    const p = item.product_variants.products;
    return p.discount_price ?? p.price;
  }

  const subtotal = items.reduce(
    (sum, item) => sum + unitPrice(item) * item.quantity,
    0,
  );
  const discount = firstOrder ? Math.round(subtotal / 10) : 0;
  const total = subtotal - discount;

  // The customer picked another post office for this PIN code
  function chooseOffice(index: number) {
    if (pin.status !== "success") return;
    const office = pin.data.offices[index];
    if (!office) return;
    setOfficeIndex(index);
    setCity(cityFor(office));
    setState(office.state);
    setDistrict(office.district);
    setLocality(office.name);
  }

  // Pick a saved address (or null for a new one)
  function chooseAddress(a: SavedAddress | null) {
    setError("");
    autoFilledRef.current = false;
    if (a) {
      setSelectedId(a.id);
      setFullName(a.full_name);
      setPhone(a.phone);
      setLine(a.line);
      setCity(a.city);
      setState(a.state);
      setPincode(a.pincode);
      setDistrict(a.district ?? "");
      setLocality(a.locality ?? "");
    } else {
      setSelectedId("new");
      setFullName("");
      setPhone("");
      setLine("");
      setCity("");
      setState("");
      setPincode("");
      setDistrict("");
      setLocality("");
      setOfficeIndex(0);
    }
  }

  async function removeAddress(a: SavedAddress) {
    const supabase = createClient();
    await supabase.from("addresses").delete().eq("id", a.id);

    const rest = addresses.filter((x) => x.id !== a.id);
    setAddresses(rest);
    if (selectedId === a.id) {
      chooseAddress(rest[0] ?? null);
    }
  }

  // Saves a new address (never saves the same one twice)
  async function saveAddress(values: AddressValues) {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const core = {
      full_name: values.fullName.trim(),
      phone: values.phone,
      line: values.line.trim(),
      city: values.city.trim(),
      state: values.state.trim(),
      pincode: values.pincode,
    };

    const { data: existing } = await supabase
      .from("addresses")
      .select("id")
      .eq("user_id", user.id)
      .match(core)
      .limit(1);

    if (existing && existing.length > 0) {
      await supabase
        .from("addresses")
        .update({
          last_used_at: new Date().toISOString(),
          district: values.district || null,
          locality: values.locality || null,
        })
        .eq("id", existing[0].id);
      return;
    }

    const { data: row } = await supabase
      .from("addresses")
      .insert({
        user_id: user.id,
        ...core,
        district: values.district || null,
        locality: values.locality || null,
      })
      .select(SAVED_COLUMNS)
      .single();

    if (row) {
      setAddresses((previous) => [row as SavedAddress, ...previous]);
      setSelectedId(row.id);
    }
  }

  async function handleAddressSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (selectedId === "new") {
      if (!/^\d{10}$/.test(phone)) {
        setError("Phone number must be 10 digits.");
        return;
      }
      if (!isValidPincodeFormat(pincode)) {
        setError("Enter a valid 6-digit PIN code.");
        return;
      }
      if (pin.status === "idle" || pin.status === "loading") {
        setError("Please wait while we check your PIN code.");
        return;
      }
      if (pin.status === "not_found") {
        setError("This PIN code was not found. Please check it and try again.");
        return;
      }

      // City and state always come from the verified PIN code
      let resolved: AddressValues = {
        fullName,
        phone,
        line,
        city,
        state,
        pincode,
        district,
        locality,
      };

      if (pin.status === "success") {
        const office =
          pin.data.offices[officeIndex] ??
          pin.data.offices[pin.data.defaultOffice];
        resolved = {
          ...resolved,
          city: cityFor(office),
          state: office.state,
          district: office.district,
          locality: office.name,
        };
        setCity(resolved.city);
        setState(resolved.state);
        setDistrict(resolved.district);
        setLocality(resolved.locality);
      } else if (!city.trim() || !state.trim()) {
        setError("Please enter your city and state.");
        return;
      }

      if (saveNew) {
        await saveAddress(resolved);
      }
    } else {
      // Remember that this address was used most recently
      const supabase = createClient();
      await supabase
        .from("addresses")
        .update({ last_used_at: new Date().toISOString() })
        .eq("id", selectedId);
    }

    setPayError("");
    orderKeyRef.current = newUuid();
    setShowPayment(true);
  }

  function closePopup() {
    setShowPayment(false);
    setPayError("");
    placingRef.current = false;
  }

  const addressPayload = {
    fullName,
    phone,
    line,
    city,
    state,
    pincode,
    district,
    locality,
  };

  // Places the order. Cash on Delivery is complete right away. A UPI order waits
  // as "pending payment" while the customer pays on the order page.
  async function placeOrder(method: Method, sessionId?: string) {
    if (placingRef.current) return;
    placingRef.current = true;
    setPayError("");
    setPaying(true);

    const supabase = createClient();
    const { data, error } = await supabase.rpc("place_order", {
      p_address: addressPayload,
      p_payment_method: method,
      ...(sessionId ? { p_session: sessionId } : {}),
      p_idempotency_key: orderKeyRef.current || null,
    });

    if (error) {
      setPaying(false);
      setPayError(error.message);
      placingRef.current = false;
      return;
    }

    // UPI: the order page opens the payment window straight away.
    // The other methods are complete (paid, or to be paid later).
    router.push(
      method === "upi"
        ? `/order-success/${data}?pay=1`
        : `/order-success/${data}`,
    );
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
        <p className="text-gray-400">Loading checkout...</p>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
        <p className="mb-6 text-gray-300">Your cart is empty.</p>
        <Link
          href="/shop"
          className="inline-block bg-gold px-6 py-3 font-bold text-ink shadow-hard"
        >
          Go to shop
        </Link>
      </main>
    );
  }

  const totalText = `₹${total.toLocaleString("en-IN")}`;

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 sm:px-8">
      <h1 className="mb-8 text-4xl">Checkout</h1>

      <div className="grid gap-10 md:grid-cols-2">
        {/* Address form */}
        <form
          onSubmit={handleAddressSubmit}
          className="rise self-start border-2 border-ink bg-paper text-ink shadow-hard"
        >
          <div aria-hidden="true">
            <div className="h-2 bg-signal" />
            <div className="h-2 bg-ink" />
            <div className="h-2 bg-gold" />
          </div>

          <div className="space-y-4 p-6">
            <h2 className="text-2xl">Delivery address</h2>

            {/* Saved addresses */}
            {addresses.length > 0 && (
              <div className="space-y-3">
                {addresses.map((a) => (
                  <div
                    key={a.id}
                    className={`border-2 p-3 ${
                      selectedId === a.id
                        ? "border-ink bg-gold"
                        : "border-ink/30 bg-[#ffffff]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => chooseAddress(a)}
                      className="block w-full text-left"
                    >
                      <span className="block font-bold">{a.full_name}</span>
                      <span className="block text-sm">
                        {a.line}, {a.city}, {a.state} - {a.pincode}
                      </span>
                      <span className="block text-sm">Phone: {a.phone}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAddress(a)}
                      className="mt-2 text-sm font-bold text-[#b3261e] hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() => chooseAddress(null)}
                  className={`w-full border-2 border-dashed p-3 text-left font-bold ${
                    selectedId === "new"
                      ? "border-ink bg-gold"
                      : "border-ink/50 bg-[#ffffff]"
                  }`}
                >
                  + Add a new address
                </button>
              </div>
            )}

            {/* New address form */}
            {selectedId === "new" && (
              <>
                <div>
                  <label className="mb-1 block font-bold">Full name</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold">
                    Phone (10 digits)
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, ""))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold">Address</label>
                  <input
                    required
                    value={line}
                    onChange={(e) => setLine(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold">
                    PIN code (6 digits)
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) =>
                      setPincode(e.target.value.replace(/\D/g, ""))
                    }
                    className={inputClass}
                  />

                  {/* Lookup status */}
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-1 min-h-[1.25rem] text-sm"
                  >
                    {pin.status === "loading" && (
                      <span className="flex items-center gap-2 text-ink/70">
                        <span
                          aria-hidden="true"
                          className="h-4 w-4 animate-spin rounded-full border-2 border-ink/30 border-t-ink"
                        />
                        Checking your PIN code...
                      </span>
                    )}
                    {pin.status === "success" && (
                      <span className="font-bold text-[#1b6e3c]">
                        ✓ {pin.data.district}, {pin.data.state}
                      </span>
                    )}
                    {pin.status === "not_found" && (
                      <span className="font-bold text-[#b3261e]">
                        {pin.message}
                      </span>
                    )}
                    {pin.status === "error" && (
                      <span className="font-bold text-[#b3261e]">
                        {pin.message}{" "}
                        <button
                          type="button"
                          onClick={retryPin}
                          className="underline"
                        >
                          Try again
                        </button>
                      </span>
                    )}
                  </div>
                </div>

                {/* Several post offices share this PIN code */}
                {pin.status === "success" && pin.data.offices.length > 1 && (
                  <div>
                    <label className="mb-1 block font-bold">
                      Post office / area
                    </label>
                    <select
                      value={officeIndex}
                      onChange={(e) => chooseOffice(Number(e.target.value))}
                      className={inputClass}
                    >
                      {pin.data.offices.map((office, index) => (
                        <option
                          key={`${office.rawName}-${index}`}
                          value={index}
                        >
                          {office.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block font-bold">
                      City / locality
                    </label>
                    <input
                      required
                      readOnly={locked}
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={locked ? lockedInputClass : inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">State</label>
                    <input
                      required
                      readOnly={locked}
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className={locked ? lockedInputClass : inputClass}
                    />
                  </div>
                </div>

                {locked && district && (
                  <div>
                    <label className="mb-1 block font-bold">District</label>
                    <input
                      readOnly
                      value={district}
                      className={lockedInputClass}
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={saveNew}
                    onChange={(e) => setSaveNew(e.target.checked)}
                    className="h-4 w-4 accent-[#0a1230]"
                  />
                  Save this address for next time
                </label>
              </>
            )}

            {error && (
              <p className="text-sm font-bold text-[#b3261e]">{error}</p>
            )}

            <button
              type="submit"
              className="w-full bg-ink py-3 font-bold text-paper shadow-hard"
            >
              Continue to payment · {totalText}
            </button>
          </div>
        </form>

        {/* Order summary (receipt) */}
        <div className="rise anim-d1 self-start">
          <h2 className="mb-4 text-2xl">Order summary</h2>
          <div className="space-y-3 border-2 border-dashed border-paper p-5">
            {items.map((item) => {
              const v = item.product_variants;
              return (
                <div
                  key={item.id}
                  className="flex justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-bold">{v.products.name}</p>
                    <p className="text-gray-300">
                      {v.color}, UK {v.size}, Qty {item.quantity}
                    </p>
                  </div>
                  <p>
                    ₹{(unitPrice(item) * item.quantity).toLocaleString("en-IN")}
                  </p>
                </div>
              );
            })}

            <div className="space-y-2 border-t-2 border-dashed border-paper/40 pt-3">
              <div className="flex justify-between text-sm text-gray-300">
                <span>Subtotal</span>
                <span>₹{subtotal.toLocaleString("en-IN")}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-sm text-gold">
                  <span>Coupon FIRST10 (10% off)</span>
                  <span>−₹{discount.toLocaleString("en-IN")}</span>
                </div>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="font-display text-2xl">Total</span>
                <span className="font-display text-2xl">{totalText}</span>
              </div>
            </div>
          </div>

          {firstOrder && (
            <p className="mt-4 border-2 border-gold p-3 text-sm text-gold">
              First order offer applied: coupon FIRST10 gives you 10% off.
            </p>
          )}

          <Link
            href="/cart"
            className="mt-4 inline-block text-sm text-gray-300 underline hover:text-gold"
          >
            Back to cart
          </Link>
        </div>
      </div>

      {/* Payment popup */}
      {showPayment && (
        <PaymentPopup
          total={total}
          fakeEnabled={fakeEnabled}
          paying={paying}
          error={payError}
          onClose={closePopup}
          onPlace={placeOrder}
        />
      )}
    </main>
  );
}
