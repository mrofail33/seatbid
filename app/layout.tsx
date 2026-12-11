import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Seatbid — Your next seat. Your price.",
  description: "Explore tickets, apply to sell and join the launch list. Purchases are closed.",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

