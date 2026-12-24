import { NextResponse } from "next/server";
import { createPincodeLookup, isValidPincodeFormat } from "@/lib/pincode";

// One shared lookup: it caches results, retries once and never lets two
// identical requests run at the same time.
const lookup = createPincodeLookup();

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ pin: string }> },
) {
  const { pin } = await params;

  if (!isValidPincodeFormat(pin)) {
    return NextResponse.json(
      { error: "Enter a valid 6-digit PIN code." },
      { status: 400 },
    );
  }

  const result = await lookup(pin);

  switch (result.kind) {
    case "ok":
      return NextResponse.json(result.data);
    case "not_found":
      return NextResponse.json(
        { error: "PIN code not found." },
        { status: 404 },
      );
    case "invalid":
      return NextResponse.json(
        { error: "Enter a valid 6-digit PIN code." },
        { status: 400 },
      );
    default: {
      const retryAfter =
        result.kind === "unavailable" && result.retryAfterMs
          ? String(Math.max(1, Math.ceil(result.retryAfterMs / 1000)))
          : undefined;
      return NextResponse.json(
        { error: "The PIN code service is unavailable right now." },
        {
          status: 503,
          headers: retryAfter ? { "Retry-After": retryAfter } : undefined,
        },
      );
    }
  }
}
