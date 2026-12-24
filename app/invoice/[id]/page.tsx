"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  amountInWords,
  buildInvoice,
  formatPaise,
  isValidGstin,
  stateCodeFor,
} from "@/lib/gst";

type Seller = {
  legal_name: string;
  address_line: string;
  city: string;
  state: string;
  state_code: string;
  pincode: string;
  gstin: string | null;
  pan: string | null;
  email: string | null;
  phone: string | null;
};

type Order = {
  id: string;
  invoice_number: string | null;
  total: number;
  discount: number;
  coupon_code: string | null;
  status: string;
  payment_method: string;
  created_at: string;
  address: {
    fullName: string;
    phone: string;
    line: string;
    city: string;
    state: string;
    pincode: string;
  };
  seller: Seller | null;
  order_items: {
    quantity: number;
    price: number;
    hsn_code: string | null;
    gst_rate: number | null;
    product_variants: {
      size: number;
      color: string;
      products: { name: string; brand: string };
    };
  }[];
};

const METHOD_LABELS: Record<string, string> = {
  card: "Card",
  upi: "UPI",
  qr: "QR Code",
  netbanking: "Net Banking",
  wallet: "Wallet",
  cod: "Cash on Delivery",
  paylater: "Pay Later",
};

const cell = "border border-ink px-2 py-1";

function InvoiceDetails() {
  const params = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();
      setEmail(user?.email ?? "");

      const { data, error } = await supabase
        .from("orders")
        .select(
          "id, invoice_number, total, discount, coupon_code, status, payment_method, created_at, address, seller, order_items(quantity, price, hsn_code, gst_rate, product_variants(size, color, products(name, brand)))",
        )
        .eq("id", params.id)
        .single();

      if (error) {
        setError(error.message);
      } else {
        setOrder(data as unknown as Order);
      }
      setLoading(false);
    }
    load();
  }, [params.id]);

  if (loading) {
    return <p className="text-gray-400">Loading your invoice...</p>;
  }

  if (error || !order) {
    return (
      <div>
        <p className="text-red-400">Could not find this invoice. {error}</p>
        <Link href="/orders" className="mt-4 inline-block underline">
          Back to orders
        </Link>
      </div>
    );
  }

  if (order.status !== "paid" && order.status !== "placed") {
    return (
      <div>
        <p className="text-gray-300">
          The invoice will be available after your payment is confirmed.
        </p>
        <Link href="/orders" className="mt-4 inline-block underline">
          Back to orders
        </Link>
      </div>
    );
  }
  const seller = order.seller;
  const isCod = order.payment_method === "cod";
  const methodLabel =
    METHOD_LABELS[order.payment_method] ?? order.payment_method;

  const buyerStateCode = stateCodeFor(order.address.state);
  const interState =
    !!seller && !!buyerStateCode && buyerStateCode !== seller.state_code;

  const invoice = buildInvoice(
    order.order_items.map((item) => ({
      description: `${item.product_variants.products.brand} ${item.product_variants.products.name} (${item.product_variants.color}, UK ${item.product_variants.size})`,
      hsn: item.hsn_code ?? "6404",
      quantity: item.quantity,
      unitPrice: item.price,
      gstRate: item.gst_rate ?? 5,
    })),
    order.discount,
    interState,
  );

  const isSample = !seller || !isValidGstin(seller.gstin);
  const date = new Date(order.created_at).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const totals = invoice.totals;

  return (
    <div>
      {/* Buttons (not printed) */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/orders"
          className="text-gray-300 underline hover:text-gold"
        >
          Back to orders
        </Link>
        <button
          onClick={() => window.print()}
          className="bg-gold px-5 py-2 font-bold text-ink shadow-hard"
        >
          Download / print invoice
        </button>
      </div>

      <article className="border-2 border-ink bg-[#ffffff] p-4 text-xs text-ink sm:p-8 print:border-0 print:p-0">
        {isSample && (
          <p className="mb-4 border-2 border-dashed border-[#b3261e] p-2 text-center text-sm font-bold text-[#b3261e]">
            SAMPLE INVOICE. This is not a valid tax invoice, because no valid
            GSTIN is set for the seller.
          </p>
        )}

        {/* Title */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-ink pb-3">
          <p className="font-display text-2xl">Tax Invoice</p>
          <p className="font-bold">Original for Recipient</p>
        </div>

        {/* Seller and invoice details */}
        <div className="grid gap-4 border-b-2 border-ink py-4 sm:grid-cols-2">
          <div>
            <p className="font-display text-lg">
              {seller?.legal_name ?? "Seller details missing"}
            </p>
            {seller && (
              <>
                <p>{seller.address_line}</p>
                <p>
                  {seller.city}, {seller.state} - {seller.pincode}
                </p>
                <p>
                  <span className="font-bold">GSTIN:</span>{" "}
                  {seller.gstin ?? "Not set"}
                </p>
                <p>
                  <span className="font-bold">State:</span> {seller.state} (Code{" "}
                  {seller.state_code})
                </p>
                {seller.pan && (
                  <p>
                    <span className="font-bold">PAN:</span> {seller.pan}
                  </p>
                )}
                {(seller.email || seller.phone) && (
                  <p>
                    {[seller.email, seller.phone].filter(Boolean).join(" | ")}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="sm:text-right">
            <p>
              <span className="font-bold">Invoice No:</span>{" "}
              {order.invoice_number ?? "Not issued"}
            </p>
            <p>
              <span className="font-bold">Invoice Date:</span> {date}
            </p>
            <p>
              <span className="font-bold">Order No:</span>{" "}
              {order.id.slice(0, 8).toUpperCase()}
            </p>
            <p>
              <span className="font-bold">Reverse charge:</span> No
            </p>
          </div>
        </div>

        {/* Buyer */}
        <div className="grid gap-4 border-b-2 border-ink py-4 sm:grid-cols-2">
          <div>
            <p className="mb-1 font-bold">Billed to / Delivered to</p>
            <p>{order.address.fullName}</p>
            <p>{order.address.line}</p>
            <p>
              {order.address.city}, {order.address.state} -{" "}
              {order.address.pincode}
            </p>
            <p>Phone: {order.address.phone}</p>
            {email && <p>{email}</p>}
          </div>
          <div className="sm:text-right">
            <p>
              <span className="font-bold">Place of supply:</span>{" "}
              {order.address.state}
              {buyerStateCode ? ` (Code ${buyerStateCode})` : ""}
            </p>
            <p>
              <span className="font-bold">Supply type:</span>{" "}
              {interState ? "Inter-state (IGST)" : "Intra-state (CGST + SGST)"}
            </p>
          </div>
        </div>

        {/* Items */}
        <div className="overflow-x-auto py-4">
          <table className="w-full min-w-[44rem] border-collapse text-left">
            <thead>
              <tr className="bg-ink/10">
                <th className={cell}>#</th>
                <th className={cell}>Description of goods</th>
                <th className={cell}>HSN</th>
                <th className={`${cell} text-right`}>Qty</th>
                <th className={`${cell} text-right`}>Price (incl. GST)</th>
                <th className={`${cell} text-right`}>Discount</th>
                <th className={`${cell} text-right`}>Taxable value</th>
                <th className={`${cell} text-right`}>GST %</th>
                {interState ? (
                  <th className={`${cell} text-right`}>IGST</th>
                ) : (
                  <>
                    <th className={`${cell} text-right`}>CGST</th>
                    <th className={`${cell} text-right`}>SGST</th>
                  </>
                )}
                <th className={`${cell} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.lines.map((line, index) => (
                <tr key={index} className="align-top">
                  <td className={cell}>{index + 1}</td>
                  <td className={cell}>{line.description}</td>
                  <td className={cell}>{line.hsn}</td>
                  <td className={`${cell} text-right`}>{line.quantity}</td>
                  <td className={`${cell} text-right`}>
                    {formatPaise(Math.round(line.unitPrice * 100))}
                  </td>
                  <td className={`${cell} text-right`}>
                    {formatPaise(line.discount)}
                  </td>
                  <td className={`${cell} text-right`}>
                    {formatPaise(line.taxable)}
                  </td>
                  <td className={`${cell} text-right`}>{line.gstRate}%</td>
                  {interState ? (
                    <td className={`${cell} text-right`}>
                      {formatPaise(line.igst)}
                    </td>
                  ) : (
                    <>
                      <td className={`${cell} text-right`}>
                        {formatPaise(line.cgst)}
                      </td>
                      <td className={`${cell} text-right`}>
                        {formatPaise(line.sgst)}
                      </td>
                    </>
                  )}
                  <td className={`${cell} text-right`}>
                    {formatPaise(line.net)}
                  </td>
                </tr>
              ))}
              <tr className="bg-ink/10 font-bold">
                <td className={cell} colSpan={3}>
                  Total
                </td>
                <td className={`${cell} text-right`}>
                  {invoice.lines.reduce((sum, l) => sum + l.quantity, 0)}
                </td>
                <td className={`${cell} text-right`}>
                  {formatPaise(totals.gross)}
                </td>
                <td className={`${cell} text-right`}>
                  {formatPaise(totals.discount)}
                </td>
                <td className={`${cell} text-right`}>
                  {formatPaise(totals.taxable)}
                </td>
                <td className={cell} />
                {interState ? (
                  <td className={`${cell} text-right`}>
                    {formatPaise(totals.igst)}
                  </td>
                ) : (
                  <>
                    <td className={`${cell} text-right`}>
                      {formatPaise(totals.cgst)}
                    </td>
                    <td className={`${cell} text-right`}>
                      {formatPaise(totals.sgst)}
                    </td>
                  </>
                )}
                <td className={`${cell} text-right`}>
                  {formatPaise(totals.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Tax summary and totals */}
        <div className="grid gap-6 border-t-2 border-ink pt-4 sm:grid-cols-2">
          <div className="overflow-x-auto">
            <p className="mb-1 font-bold">Tax summary</p>
            <table className="w-full min-w-[18rem] border-collapse text-left">
              <thead>
                <tr className="bg-ink/10">
                  <th className={cell}>HSN</th>
                  <th className={`${cell} text-right`}>Taxable</th>
                  <th className={`${cell} text-right`}>Rate</th>
                  <th className={`${cell} text-right`}>GST</th>
                </tr>
              </thead>
              <tbody>
                {invoice.summary.map((row) => (
                  <tr key={`${row.hsn}-${row.rate}`}>
                    <td className={cell}>{row.hsn}</td>
                    <td className={`${cell} text-right`}>
                      {formatPaise(row.taxable)}
                    </td>
                    <td className={`${cell} text-right`}>{row.rate}%</td>
                    <td className={`${cell} text-right`}>
                      {formatPaise(row.tax)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span>Total before coupon (incl. GST)</span>
              <span>{formatPaise(totals.gross)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between">
                <span>Coupon {order.coupon_code}</span>
                <span>−{formatPaise(totals.discount)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Taxable value</span>
              <span>{formatPaise(totals.taxable)}</span>
            </div>
            {interState ? (
              <div className="flex justify-between">
                <span>IGST</span>
                <span>{formatPaise(totals.igst)}</span>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <span>CGST</span>
                  <span>{formatPaise(totals.cgst)}</span>
                </div>
                <div className="flex justify-between">
                  <span>SGST</span>
                  <span>{formatPaise(totals.sgst)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between border-t-2 border-ink pt-2 font-display text-lg">
              <span>{isCod ? "Amount due" : "Grand total"}</span>
              <span>{formatPaise(totals.total)}</span>
            </div>
          </div>
        </div>

        <p className="mt-4 font-bold">
          Amount in words: {amountInWords(totals.total)}
        </p>

        {/* Payment and signature */}
        <div className="mt-6 grid gap-6 border-t-2 border-dashed border-ink pt-4 sm:grid-cols-2">
          <div>
            <p>
              <span className="font-bold">Payment method:</span> {methodLabel}
            </p>
            <p>
              <span className="font-bold">Payment status:</span>{" "}
              {order.payment_method === "paylater"
                ? "Pay later (not yet paid)"
                : isCod
                  ? "To be paid on delivery"
                  : order.status.toUpperCase()}
            </p>
            <p className="mt-3 text-ink/70">
              Prices include GST. This is a computer-generated invoice.
            </p>
          </div>
          <div className="sm:text-right">
            <p className="font-bold">
              For {seller?.legal_name ?? "the seller"}
            </p>
            <p className="mt-8">Authorised signatory</p>
          </div>
        </div>
      </article>
    </div>
  );
}

export default function InvoicePage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8 print:max-w-none print:p-0">
      <Suspense
        fallback={<p className="text-gray-400">Loading your invoice...</p>}
      >
        <InvoiceDetails />
      </Suspense>
    </main>
  );
}
