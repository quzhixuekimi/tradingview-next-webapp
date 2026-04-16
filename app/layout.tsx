import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tradingview next webapp",
  description: "Chan trading UI powered by Next.js and lightweight-charts",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
