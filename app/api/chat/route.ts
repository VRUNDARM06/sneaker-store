import { NextResponse } from "next/server";
import { ApiError, GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { runChat, validateMessages } from "@/lib/chat";
import { searchProducts } from "@/lib/chatTools";

// Primary model (can be overridden in .env.local) + free-tier fallbacks on 503/429
const MODELS = Array.from(
  new Set([
    process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.6-flash",
  ]),
);

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fail("The shoe finder is not set up yet.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Something was wrong with the message.", 400);
  }

  const check = validateMessages(
    (body as { messages?: unknown } | null)?.messages,
  );
  if (!check.ok) {
    return fail(check.error, 400);
  }

  // Only logged-in customers can chat, so usage can be limited per person
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return fail("Please log in to use the shoe finder.", 401);
  }

  // Limits per person: 15 messages in 10 minutes and 100 per day (set in the database)
  const { error: quotaError } = await supabase.rpc("use_chat_quota");
  if (quotaError) {
    if (quotaError.message.includes("chat_limit")) {
      return fail(
        "You have asked a lot of questions. Please try again in a little while.",
        429,
      );
    }
    return fail("The shoe finder is unavailable right now.", 503);
  }

  try {
    const client = new GoogleGenAI({
      apiKey,
      httpOptions: { timeout: 25_000 },
    });

    let lastError: unknown;
    for (const model of MODELS) {
      try {
        const result = await runChat({
          client,
          model,
          messages: check.messages,
          search: (input) => searchProducts(supabase, input),
        });
        return NextResponse.json(result);
      } catch (error) {
        lastError = error;
        const retryable =
          error instanceof ApiError &&
          (error.status === 503 ||
            error.status === 504 ||
            error.status === 500 ||
            error.status === 429);
        if (!retryable) throw error;
        console.warn(
          `Shoe finder: ${model} busy (${error.status}), trying fallback...`,
        );
      }
    }

    throw lastError;
  } catch (error) {
    const status = error instanceof ApiError ? error.status : undefined;
    const reason = error instanceof Error ? error.message : "unknown";

    // The reason is always written to the terminal (it never contains the key)
    console.error("Shoe finder error:", status ?? "no status", reason);

    // While developing, the reason is also shown in the chat. Visitors on a live site never see it.
    const note =
      process.env.NODE_ENV !== "production"
        ? ` (Developer note: ${status ?? "no status"}: ${reason.slice(0, 200)})`
        : "";

    return fail(
      "The shoe finder could not answer right now. Please try again in a moment." +
        note,
      502,
    );
  }
}
