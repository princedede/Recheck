import type { Metadata } from "next";
import "./globals.css";
import "./theme.css";
import "./app.css";

export const metadata: Metadata = {
  title: "ReCheck — Every device has a story",
  description:
    "A clearer way to understand a used phone before you buy. Explore device inspections, repair history and verifiable records with ReCheck.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://recheck.vercel.app"
  ),
  openGraph: {
    title: "ReCheck — Verify before you buy",
    description: "Every device has a story. Make yours verifiable.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
