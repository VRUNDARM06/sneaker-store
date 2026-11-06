"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { createClient } from "@/lib/supabase/client";
import { cityFor, isValidPincodeFormat } from "@/lib/pincode";
import { usePincodeLookup } from "@/lib/usePincodeLookup";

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

type Method = "card" | "upi" | "qr" | "netbanking" | "wallet" | "cod";

const FAILING_BANK = "Test Bank (always fails)";
const BANKS = [
  "State Bank of India",
  "HDFC Bank",
  "ICICI Bank",
  "Axis Bank",
  "Kotak Mahindra Bank",
  FAILING_BANK,
];
const WALLETS = ["Paytm", "PhonePe", "Amazon Pay", "MobiKwik"];
const METHODS: { id: Method; label: string }[] = [
  { id: "card", label: "Card" },
  { id: "upi", label: "UPI" },
  { id: "qr", label: "QR Code" },
  { id: "netbanking", label: "Net Banking" },
  { id: "wallet", label: "Wallet" },
  { id: "cod", label: "Cash on Delivery" },
];

const SAVED_COLUMNS =
  "id, full_name, phone, line, city, state, pincode, district, locality";

const inputClass = "w-full border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink";
const lockedInputClass =
  "w-full cursor-not-allowed border-2 border-ink bg-ink/10 px-3 py-2 text-ink";
const noticeClass =
  "border-2 border-dashed border-ink bg-gold/30 p-3 text-sm text-ink";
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

  // Fake payment popup
  const [showPayment, setShowPayment] = useState(false);
  const [method, setMethod] = useState<Method>("card");
  const [cardNumber, setCardNumber] = useState("");
  const [cardName, setCardName] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [upiId, setUpiId] = useState("");
  const [bank, setBank] = useState("");
  const [wallet, setWallet] = useState("");
  const [payError, setPayError] = useState("");
  const [paying, setPaying] = useState(false);

  // QR payment
  const [qrSessionId, setQrSessionId] = useState<string | null>(null);
  const [qrError, setQrError] = useState("");
  const placingRef = useRef(false);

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
        .eq("user_id", user.id);
      setFirstOrder((count ?? 0) === 0);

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

  // Create a QR payment session when the QR tab is opened
  useEffect(() => {
    if (!showPayment || method !== "qr" || qrSessionId) return;

    let cancelled = false;

    async function createSession() {
      setQrError("");
      const supabase = createClient();
      const { data, error } = await supabase.rpc("create_payment_session");
      if (cancelled) return;
      if (error) {
        setQrError(error.message);
        return;
      }
      setQrSessionId(data as string);
    }

    createSession();

    return () => {
      cancelled = true;
    };
  }, [showPayment, method, qrSessionId]);

  // Check every 2 seconds whether the QR was scanned and confirmed
  useEffect(() => {
    if (!showPayment || method !== "qr" || !qrSessionId) return;

    const supabase = createClient();
    const sessionId = qrSessionId;

    const timer = setInterval(async () => {
      const { data } = await supabase.rpc("get_payment_session", {
        p_id: sessionId,
      });
      if (data && data.length > 0 && data[0].status === "paid") {
        clearInterval(timer);
        finishQrOrder(sessionId);
      }
    }, 2000);

    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showPayment, method, qrSessionId]);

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
    setShowPayment(true);
  }

  function closePopup() {
    setShowPayment(false);
    setQrSessionId(null);
    setQrError("");
    setPayError("");
    placingRef.current = false;
  }

  function chooseMethod(m: Method) {
    setMethod(m);
    setPayError("");
  }

  function formatCardNumber(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 16);
    return digits.replace(/(.{4})/g, "$1 ").trim();
  }

  function formatExpiry(value: string) {
    const digits = value.replace(/\D/g, "").slice(0, 4);
    if (digits.length <= 2) return digits;
    return digits.slice(0, 2) + "/" + digits.slice(2);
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

  // Places the order after the QR payment was confirmed
  async function finishQrOrder(sessionId: string) {
    if (placingRef.current) return;
    placingRef.current = true;
    setPayError("");
    setPaying(true);

    const supabase = createClient();
    const { data, error } = await supabase.rpc("place_order", {
      p_address: addressPayload,
      p_payment_method: "qr",
      p_session: sessionId,
    });

    if (error) {
      setPaying(false);
      setPayError(error.message);
      setQrSessionId(null);
      placingRef.current = false;
      return;
    }

    router.push(`/order-success/${data}`);
  }

  // Button for testing without a phone
  async function simulateScan() {
    if (!qrSessionId) return;
    setPayError("");

    const supabase = createClient();
    const { data, error } = await supabase.rpc("confirm_payment_session", {
      p_id: qrSessionId,
    });

    if (error || !data) {
      setPayError(
        error?.message ??
          "This QR code has expired. Close the popup and try again.",
      );
      return;
    }

    finishQrOrder(qrSessionId);
  }

  async function handlePay(e: React.FormEvent) {
    e.preventDefault();
    setPayError("");

    if (method === "qr") return;

    const digits = cardNumber.replace(/\s/g, "");

    // 1. Check the form for the chosen method
    if (method === "card") {
      if (digits.length !== 16) {
        setPayError("Card number must be 16 digits.");
        return;
      }
      if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry)) {
        setPayError("Expiry must look like MM/YY, for example 12/30.");
        return;
      }
      if (!/^\d{3}$/.test(cvv)) {
        setPayError("CVV must be 3 digits.");
        return;
      }
    }

    if (method === "upi" && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upiId.trim())) {
      setPayError("Enter a valid UPI ID, for example test@upi.");
      return;
    }

    if (method === "netbanking" && !bank) {
      setPayError("Please choose a bank.");
      return;
    }

    if (method === "wallet" && !wallet) {
      setPayError("Please choose a wallet.");
      return;
    }

    setPaying(true);

    // 2. Pretend the bank is thinking...
    await new Promise((resolve) =>
      setTimeout(resolve, method === "cod" ? 800 : 2000),
    );

    // 3. Fake success or failure
    if (method === "card") {
      if (digits === "4000000000000002") {
        setPayError("Payment declined by the bank (test card). Try again.");
        setPaying(false);
        return;
      }
      if (digits !== "4111111111111111") {
        setPayError(
          "This is a fake payment. Use the test card 4111 1111 1111 1111.",
        );
        setPaying(false);
        return;
      }
    }

    if (method === "upi" && upiId.trim().toLowerCase() === "failure@upi") {
      setPayError("UPI payment failed (test ID). Try another UPI ID.");
      setPaying(false);
      return;
    }

    if (method === "netbanking" && bank === FAILING_BANK) {
      setPayError(
        "Net banking payment failed (test bank). Choose another bank.",
      );
      setPaying(false);
      return;
    }

    // 4. Save the order
    const supabase = createClient();
    const { data, error } = await supabase.rpc("place_order", {
      p_address: addressPayload,
      p_payment_method: method,
    });

    setPaying(false);

    if (error) {
      setPayError(error.message);
      return;
    }

    router.push(`/order-success/${data}`);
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

      {/* Fake payment popup */}
      {showPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handlePay}
            className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto bg-white p-6 text-black"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-2xl">Test Payment</h2>
              <button
                type="button"
                onClick={closePopup}
                disabled={paying}
                className="text-3xl leading-none text-ink/60 hover:text-ink disabled:opacity-30"
              >
                ×
              </button>
            </div>

            {/* Payment method tabs */}
            <div className="flex flex-wrap gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={paying}
                  onClick={() => chooseMethod(m.id)}
                  className={`border-2 border-ink px-3 py-1 text-sm font-bold ${
                    method === m.id
                      ? "bg-ink text-paper"
                      : "bg-[#ffffff] text-ink hover:bg-gold"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Card */}
            {method === "card" && (
              <>
                <p className={noticeClass}>
                  Fake payment. Test card: <strong>4111 1111 1111 1111</strong>,
                  any future expiry, any 3-digit CVV. To test a failure, use{" "}
                  <strong>4000 0000 0000 0002</strong>.
                </p>

                <div>
                  <label className="mb-1 block font-bold">Card number</label>
                  <input
                    inputMode="numeric"
                    placeholder="4111 1111 1111 1111"
                    value={cardNumber}
                    onChange={(e) =>
                      setCardNumber(formatCardNumber(e.target.value))
                    }
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-1 block font-bold">Name on card</label>
                  <input
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block font-bold">
                      Expiry (MM/YY)
                    </label>
                    <input
                      inputMode="numeric"
                      placeholder="12/30"
                      value={expiry}
                      onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-bold">CVV</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={3}
                      value={cvv}
                      onChange={(e) =>
                        setCvv(e.target.value.replace(/\D/g, ""))
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </>
            )}

            {/* UPI */}
            {method === "upi" && (
              <>
                <p className={noticeClass}>
                  Fake payment. Any valid-looking UPI ID works, like{" "}
                  <strong>test@upi</strong>. To test a failure, use{" "}
                  <strong>failure@upi</strong>.
                </p>
                <div>
                  <label className="mb-1 block font-bold">UPI ID</label>
                  <input
                    placeholder="name@upi"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </>
            )}

            {/* QR code */}
            {method === "qr" && (
              <>
                <p className={noticeClass}>
                  Fake payment. Scan this QR code with your phone camera and tap{" "}
                  <strong>Confirm payment</strong>. This page will place your
                  order automatically.
                </p>

                {qrError && (
                  <p className="text-sm font-bold text-[#b3261e]">{qrError}</p>
                )}

                {!qrSessionId && !qrError && (
                  <p className="py-8 text-center text-sm text-ink/70">
                    Creating QR code...
                  </p>
                )}

                {qrSessionId && (
                  <div className="flex flex-col items-center gap-3">
                    <div className="border-2 border-ink bg-[#ffffff] p-3">
                      <QRCodeSVG
                        value={`${window.location.origin}/pay/${qrSessionId}`}
                        size={200}
                      />
                    </div>

                    <p className="text-sm">
                      {paying
                        ? "Payment received! Placing your order..."
                        : `Waiting for payment of ${totalText}...`}
                    </p>

                    {window.location.hostname === "localhost" && !paying && (
                      <p className="border-2 border-dashed border-ink bg-[#ffe3e0] p-3 text-xs text-ink">
                        You opened this site as localhost, so a phone cannot
                        open this QR code. Use the button below, or open the
                        site with the network address of your computer.
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={paying}
                      onClick={simulateScan}
                      className="w-full border-2 border-ink py-2 text-sm font-bold hover:bg-gold disabled:opacity-50"
                    >
                      Simulate scan (no phone needed)
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Net banking */}
            {method === "netbanking" && (
              <>
                <p className={noticeClass}>
                  Fake payment. Choose any bank. The last one always fails, so
                  you can test a failed payment.
                </p>
                <div className="space-y-2">
                  {BANKS.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => setBank(b)}
                      className={optionClass(bank === b)}
                    >
                      {b}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Wallet */}
            {method === "wallet" && (
              <>
                <p className={noticeClass}>
                  Fake payment. Choose any wallet, and the payment will succeed.
                </p>
                <div className="space-y-2">
                  {WALLETS.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setWallet(w)}
                      className={optionClass(wallet === w)}
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </>
            )}

            {/* Cash on delivery */}
            {method === "cod" && (
              <p className={noticeClass}>
                You pay <strong>{totalText}</strong> in cash when your order is
                delivered. Nothing is charged now.
              </p>
            )}

            {payError && (
              <p className="text-sm font-bold text-[#b3261e]">{payError}</p>
            )}

            {method !== "qr" && (
              <button
                type="submit"
                disabled={paying}
                className="w-full bg-ink py-3 font-bold text-paper shadow-hard disabled:opacity-60"
              >
                {paying
                  ? method === "cod"
                    ? "Placing order..."
                    : "Processing payment..."
                  : method === "cod"
                    ? `Place order · Pay ${totalText} on delivery`
                    : `Pay ${totalText}`}
              </button>
            )}
          </form>
        </div>
      )}
    </main>
  );
}
