"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import ProductImage from "@/components/ProductImage";

type ChatProduct = {
  id: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  original_price: number | null;
  discount_percent: number;
  image: string | null;
  url: string;
};

type UiMessage = {
  role: "user" | "assistant";
  content: string;
  products?: ChatProduct[];
  needsLogin?: boolean;
};

const SUGGESTIONS = [
  "Running shoes under ₹5,000",
  "Show me the best deals",
  "Something for the gym",
];

// Pages where the chat button would get in the way
const HIDDEN_ON = ["/checkout", "/pay/", "/invoice/"];

const MAX_MESSAGE_CHARS = 500;
const REQUEST_TIMEOUT_MS = 35000;

export default function ChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sendingRef = useRef(false);

  // Keep the newest message in view
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  if (HIDDEN_ON.some((prefix) => pathname.startsWith(prefix))) {
    return null;
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || sendingRef.current) return;

    sendingRef.current = true;
    setLoading(true);
    setInput("");

    const history: UiMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history.map((m) => ({ role: m.role, content: m.content })),
        }),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => null);

      if (res.status === 401) {
        setMessages([
          ...history,
          {
            role: "assistant",
            content: "Please log in to use the shoe finder.",
            needsLogin: true,
          },
        ]);
      } else if (!res.ok || !data || typeof data.reply !== "string") {
        setMessages([
          ...history,
          {
            role: "assistant",
            content:
              (data && typeof data.error === "string" && data.error) ||
              "Something went wrong. Please try again.",
          },
        ]);
      } else {
        setMessages([
          ...history,
          {
            role: "assistant",
            content: data.reply,
            products: Array.isArray(data.products) ? data.products : [],
          },
        ]);
      }
    } catch (error) {
      const timedOut = error instanceof Error && error.name === "AbortError";
      setMessages([
        ...history,
        {
          role: "assistant",
          content: timedOut
            ? "That is taking too long. Please try again."
            : "I could not reach the shop. Check your connection and try again.",
        },
      ]);
    } finally {
      clearTimeout(timer);
      sendingRef.current = false;
      setLoading(false);
    }
  }

  function reset() {
    setMessages([]);
    setInput("");
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-40 bg-gold px-4 py-3 font-bold text-ink shadow-hard print:hidden"
      >
        Shoe finder
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Shoe finder chat"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
      className="fixed inset-x-0 bottom-0 z-50 flex h-[85vh] flex-col border-2 border-paper bg-ink text-paper shadow-hard print:hidden sm:inset-x-auto sm:bottom-4 sm:right-4 sm:h-[34rem] sm:w-[24rem]"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b-2 border-paper px-3 py-2">
        <p className="font-display text-lg">Shoe finder</p>
        <div className="flex items-center gap-3 text-sm">
          {messages.length > 0 && (
            <button
              onClick={reset}
              className="text-gray-300 underline hover:text-gold"
            >
              New chat
            </button>
          )}
          <button
            onClick={() => setOpen(false)}
            aria-label="Close chat"
            className="text-2xl leading-none hover:text-gold"
          >
            ×
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        aria-live="polite"
        className="flex flex-1 flex-col gap-3 overflow-y-auto p-3"
      >
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-gray-300">
              Tell me what you are looking for, like a type of shoe, a budget, a
              color or a size, and I will search the shop for you.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => send(suggestion)}
                  className="border-2 border-paper px-2 py-1 text-left text-sm hover:bg-paper hover:text-ink"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={index}
            className={`flex flex-col gap-2 ${
              message.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <p
              className={`max-w-[90%] whitespace-pre-wrap border-2 border-ink p-2 text-sm ${
                message.role === "user"
                  ? "bg-gold text-ink"
                  : "bg-paper text-ink"
              }`}
            >
              {message.content}
            </p>

            {message.needsLogin && (
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="bg-gold px-3 py-1 text-sm font-bold text-ink shadow-hard"
              >
                Log in
              </Link>
            )}

            {message.products && message.products.length > 0 && (
              <div className="w-full space-y-2">
                {message.products.map((product) => (
                  <Link
                    key={product.id}
                    href={product.url}
                    onClick={() => setOpen(false)}
                    className="flex gap-3 border-2 border-ink bg-paper p-2 text-ink"
                  >
                    {product.image && (
                      <div className="relative h-16 w-20 shrink-0 border-2 border-ink bg-[#ffffff]">
                        <ProductImage
                          src={product.image}
                          alt={product.name}
                          sizes="80px"
                          className="object-contain"
                        />
                      </div>
                    )}
                    <div className="min-w-0 text-sm">
                      <p className="truncate font-bold">{product.name}</p>
                      <p className="truncate text-xs text-ink/70">
                        {product.brand}, {product.category}
                      </p>
                      <p>
                        <span className="font-bold">
                          ₹{product.price.toLocaleString("en-IN")}
                        </span>{" "}
                        {product.original_price !== null && (
                          <span className="text-xs text-ink/60">
                            <span className="line-through">
                              ₹{product.original_price.toLocaleString("en-IN")}
                            </span>{" "}
                            {product.discount_percent}% off
                          </span>
                        )}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <p
            role="status"
            className="flex items-center gap-2 text-sm text-gray-300"
          >
            <span
              aria-hidden="true"
              className="h-4 w-4 animate-spin rounded-full border-2 border-paper/30 border-t-paper"
            />
            Looking through the shop...
          </p>
        )}

        <div ref={endRef} />
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="border-t-2 border-paper p-3"
      >
        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={MAX_MESSAGE_CHARS}
            placeholder="Ask about a shoe..."
            aria-label="Your message"
            className="min-w-0 flex-1 border-2 border-ink bg-[#ffffff] px-3 py-2 text-ink"
          />
          <button
            type="submit"
            disabled={loading || input.trim().length === 0}
            className="bg-gold px-4 py-2 font-bold text-ink shadow-hard disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-400">
          AI assistant. It can make mistakes, so check details on the product
          page.
        </p>
      </form>
    </div>
  );
}
