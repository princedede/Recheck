import type { Metadata } from "next";
import "./globals.css";
import "./theme.css";
import "./app.css";

export const metadata: Metadata = {
  title:
    "ReCheck — Stellar Device Provenance & Consumer Protection Infrastructure",
  description:
    "ReCheck is a Stellar-based device verification and provenance platform that gives used smartphones a verifiable digital history through independent inspections, cryptographic commitments and Soroban smart contracts.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://recheck.vercel.app"
  ),
  openGraph: {
    title: "ReCheck — Built on Stellar",
    description:
      "Consumer Protection & Device Provenance Infrastructure for used smartphones.",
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
