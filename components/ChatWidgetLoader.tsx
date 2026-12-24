"use client";

import dynamic from "next/dynamic";

// The chat button is not needed to show the page, so its code is loaded afterwards.
const ChatWidget = dynamic(() => import("@/components/ChatWidget"), {
  ssr: false,
});

// The shoe finder uses the paid Anthropic service, so it only appears when you switch it on
// with NEXT_PUBLIC_CHAT_ENABLED=true (and have set ANTHROPIC_API_KEY).
export default function ChatWidgetLoader() {
  if (process.env.NEXT_PUBLIC_CHAT_ENABLED !== "true") return null;
  return <ChatWidget />;
}
