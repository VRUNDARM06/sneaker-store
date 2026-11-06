// GST helpers for invoices.
//
// All money inside the calculations is in PAISE (whole numbers), so there are
// no floating point surprises. Prices in the store include GST, so the tax is
// worked out "backwards" from the amount the customer pays.

// ---------- State codes ----------

type StateInfo = { code: string; name: string };

export const GST_STATES: StateInfo[] = [
  { code: "01", name: "Jammu & Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra & Nagar Haveli and Daman & Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman & Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
];

// Other spellings that India Post or customers may use
const STATE_ALIASES: Record<string, string> = {
  "nct of delhi": "07",
  "delhi nct": "07",
  orissa: "21",
  pondicherry: "34",
  uttaranchal: "05",
  "daman and diu": "26",
  "dadra and nagar haveli": "26",
  "dadra and nagar haveli and daman and diu": "26",
  "andaman and nicobar": "35",
  "andaman and nicobar islands": "35",
  "andaman nicobar islands": "35",
  "jammu and kashmir": "01",
  "j and k": "01",
};

function normalizeState(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STATE_LOOKUP = new Map<string, string>();
for (const state of GST_STATES) {
  STATE_LOOKUP.set(normalizeState(state.name), state.code);
}
for (const [alias, code] of Object.entries(STATE_ALIASES)) {
  STATE_LOOKUP.set(alias, code);
}

/** "Maharashtra" -> "27". Returns null when the state is not recognised. */
export function stateCodeFor(state: string): string | null {
  return STATE_LOOKUP.get(normalizeState(state)) ?? null;
}

export function stateNameForCode(code: string): string | null {
  return GST_STATES.find((s) => s.code === code)?.name ?? null;
}

// ---------- GSTIN ----------

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const GSTIN_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The 15th character of a GSTIN is a check character */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARS.indexOf(first14[i]);
    if (value < 0) return "";
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARS[(36 - (sum % 36)) % 36];
}

/** True only for a correctly formed GSTIN with a valid state code and check character */
export function isValidGstin(gstin: string | null | undefined): boolean {
  if (!gstin) return false;
  const value = gstin.trim().toUpperCase();
  if (!GSTIN_PATTERN.test(value)) return false;
  if (!stateNameForCode(value.slice(0, 2))) return false;
  return gstinCheckChar(value.slice(0, 14)) === value[14];
}

// ---------- Tax calculation ----------

export type InvoiceLineInput = {
  description: string;
  hsn: string;
  quantity: number;
  /** Price of ONE pair in rupees, GST included */
  unitPrice: number;
  /** GST rate in percent, for example 5 or 18 */
  gstRate: number;
};

export type InvoiceLine = InvoiceLineInput & {
  gross: number; // paise, before the coupon
  discount: number; // paise, this line's share of the coupon
  net: number; // paise, what the customer pays for this line (GST included)
  taxable: number; // paise, value without GST
  tax: number; // paise, total GST
  cgst: number;
  sgst: number;
  igst: number;
};

export type TaxSummaryRow = {
  hsn: string;
  rate: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
};

export type InvoiceTotals = {
  gross: number;
  discount: number;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  tax: number;
  total: number;
};

export type BuiltInvoice = {
  lines: InvoiceLine[];
  totals: InvoiceTotals;
  summary: TaxSummaryRow[];
  interState: boolean;
};

/** Splits `total` over `weights` so that the parts add up to exactly `total` */
export function allocate(total: number, weights: number[]): number[] {
  const weightSum = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0 || weightSum <= 0) return weights.map(() => 0);

  const parts = weights.map((w) => Math.floor((total * w) / weightSum));
  const remainders = weights.map((w, index) => ({
    index,
    remainder: (total * w) % weightSum,
  }));

  let leftover = total - parts.reduce((sum, p) => sum + p, 0);
  remainders.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of remainders) {
    if (leftover <= 0) break;
    parts[index] += 1;
    leftover -= 1;
  }
  return parts;
}

/**
 * Builds the invoice figures.
 * @param discountRupees  the coupon discount for the whole order, in rupees
 * @param interState      true when the buyer's state differs from the seller's
 */
export function buildInvoice(
  inputs: InvoiceLineInput[],
  discountRupees: number,
  interState: boolean,
): BuiltInvoice {
  const grossValues = inputs.map(
    (l) => Math.round(l.unitPrice * 100) * l.quantity,
  );
  const discounts = allocate(
    Math.min(
      Math.round(discountRupees * 100),
      grossValues.reduce((s, g) => s + g, 0),
    ),
    grossValues,
  );

  const lines: InvoiceLine[] = inputs.map((input, i) => {
    const gross = grossValues[i];
    const discount = discounts[i];
    const net = gross - discount;
    const rateBasis = Math.round(input.gstRate * 100);
    const taxable = Math.round((net * 10000) / (10000 + rateBasis));
    const tax = net - taxable;

    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (interState) {
      igst = tax;
    } else {
      cgst = Math.floor(tax / 2);
      sgst = tax - cgst;
    }

    return { ...input, gross, discount, net, taxable, tax, cgst, sgst, igst };
  });

  const totals: InvoiceTotals = {
    gross: 0,
    discount: 0,
    taxable: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    tax: 0,
    total: 0,
  };
  const groups = new Map<string, TaxSummaryRow>();

  for (const line of lines) {
    totals.gross += line.gross;
    totals.discount += line.discount;
    totals.taxable += line.taxable;
    totals.cgst += line.cgst;
    totals.sgst += line.sgst;
    totals.igst += line.igst;
    totals.tax += line.tax;
    totals.total += line.net;

    const key = `${line.hsn}|${line.gstRate}`;
    const row = groups.get(key) ?? {
      hsn: line.hsn,
      rate: line.gstRate,
      taxable: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
      tax: 0,
    };
    row.taxable += line.taxable;
    row.cgst += line.cgst;
    row.sgst += line.sgst;
    row.igst += line.igst;
    row.tax += line.tax;
    groups.set(key, row);
  }

  return { lines, totals, summary: Array.from(groups.values()), interState };
}

// ---------- Formatting ----------

/** 989800 (paise) -> "₹9,898.00" */
export function formatPaise(paise: number): string {
  return (
    "₹" +
    (paise / 100).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");
}

function belowThousand(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds) parts.push(ONES[hundreds] + " Hundred");
  if (rest) parts.push(belowHundred(rest));
  return parts.join(" ");
}

function rupeesInWords(rupees: number): string {
  if (rupees === 0) return "Zero";

  const groups: [number, string][] = [
    [10000000, "Crore"],
    [100000, "Lakh"],
    [1000, "Thousand"],
  ];

  let remaining = rupees;
  const words: string[] = [];

  for (const [size, name] of groups) {
    const count = Math.floor(remaining / size);
    if (count > 0) {
      words.push(
        (count >= 100 ? rupeesInWords(count) : belowHundred(count)) +
          " " +
          name,
      );
      remaining %= size;
    }
  }

  if (remaining > 0) words.push(belowThousand(remaining));
  return words.join(" ");
}

/** 989800 (paise) -> "Rupees Nine Thousand Eight Hundred Ninety Eight Only" */
export function amountInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const rest = paise % 100;
  let text = "Rupees " + rupeesInWords(rupees);
  if (rest > 0) text += " and " + belowHundred(rest) + " Paise";
  return text + " Only";
}
