import type { Metadata } from "next";
import { Suspense } from "react";
import { Alfa_Slab_One, Courier_Prime } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ChatWidgetLoader from "@/components/ChatWidgetLoader";

const slab = Alfa_Slab_One({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-slab",
});

const courier = Courier_Prime({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-courier",
});

export const metadata: Metadata = {
  title: "Sneaker Store",
  description: "Retro-style sneakers, delivered",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${slab.variable} ${courier.variable}`}>
      <body className="flex min-h-screen flex-col">
        <Suspense fallback={null}>
          <Navbar />
        </Suspense>
        <div className="flex-1">{children}</div>
        <Footer />
        <Suspense fallback={null}>
          <ChatWidgetLoader />
        </Suspense>
        {/* The visitor counter only exists on Vercel. Elsewhere its script would give a 404 error in the console. */}
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  );
}
