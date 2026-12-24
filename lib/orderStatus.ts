// How an order's status is shown to the customer.
//
//   pending_payment   a UPI order waiting for the customer to pay (held 15 minutes)
//   payment_observed  the gateway saw a matching bank alert. Not yet trusted.
//   paid              the gateway confirmed the money against the bank statement
//   placed            Cash on Delivery order
//   expired, cancelled, payment_failed   the order was given up
//   needs_review      something did not add up (for example a different amount)

export const PAYMENT_HOLD_MINUTES = 15;

export function statusLabel(status: string): string {
  switch (status) {
    case "pending_payment":
      return "Waiting for payment";
    case "payment_observed":
      return "Payment received";
    case "paid":
      return "Paid";
    case "placed":
      return "Placed";
    case "expired":
      return "Expired";
    case "cancelled":
      return "Cancelled";
    case "payment_failed":
      return "Payment failed";
    case "needs_review":
      return "Under review";
    default:
      return status;
  }
}

export function statusBadgeClass(status: string): string {
  switch (status) {
    case "paid":
      return "bg-[#1b6e3c] text-paper";
    case "placed":
    case "pending_payment":
      return "bg-gold text-ink";
    case "payment_observed":
      return "bg-[#2457a6] text-paper";
    case "needs_review":
    case "payment_failed":
      return "bg-[#b3261e] text-paper";
    default:
      return "bg-ink text-paper";
  }
}

/** An invoice exists only for orders that are paid, or Cash on Delivery */
export function hasInvoice(status: string): boolean {
  return status === "paid" || status === "placed";
}

/** The customer can still pay */
export function canPay(status: string): boolean {
  return status === "pending_payment";
}

/** The page should keep checking for news */
export function isWaiting(status: string): boolean {
  return status === "pending_payment" || status === "payment_observed";
}

// ---- Payment methods ----

export const PAY_LATER_DAYS = 15;

export const METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  cod: "Cash on Delivery",
  card: "Card",
  netbanking: "Net Banking",
  wallet: "Wallet",
  qr: "QR Code",
  paylater: "Pay Later",
};

export function methodLabel(method: string): string {
  return METHOD_LABELS[method] ?? method;
}

/** The day a Pay Later order has to be paid by */
export function payLaterDueDate(orderedAt: string): Date {
  const due = new Date(orderedAt);
  due.setDate(due.getDate() + PAY_LATER_DAYS);
  return due;
}

export function formatDueDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
