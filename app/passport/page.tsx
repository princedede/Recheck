"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const SAMPLE_PASSPORTS = [
  {
    id: "RC-8F2K-19QX",
    title: "Apple iPhone 13 Pro · 256 GB Sierra Blue",
    note: "Retailer certified + battery repair + independent technician inspection",
  },
  {
    id: "RC-4M9V-72KP",
    title: "Samsung Galaxy S23 Ultra · 512 GB Phantom Black",
    note: "Seller declared + fully verified 7-category inspection",
  },
  {
    id: "RC-9T3D-55WN",
    title: "Apple iPhone 12 · 128 GB Pacific Blue",
    note: "Seller declared only — awaiting independent inspection",
  },
];

export default function PassportLookupPage() {
  const router = useRouter();
  const [recheckId, setRecheckId] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = recheckId.trim().toUpperCase();
    if (!cleaned) return;
    router.push(`/passport/${encodeURIComponent(cleaned)}`);
  }

  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap">
        <div className="rc-page-head">
          <div>
            <div className="section-kicker">PUBLIC PASSPORT LOOKUP</div>
            <h1>Verify a device passport</h1>
            <p className="rc-sub">
              Scan a device’s QR code or enter its opaque ReCheck ID to inspect
              declarations, independent inspection checklists, repair logs,
              disputes, and Stellar/Soroban integrity proofs.
            </p>
          </div>
          <Link href="/dashboard" className="btn-ghost">
            Register a device ↗
          </Link>
        </div>

        <div className="rc-card" style={{ maxWidth: 680 }}>
          <form onSubmit={handleSubmit} className="rc-stack">
            <div className="rc-field">
              <label htmlFor="lookup-input">Opaque ReCheck Passport ID</label>
              <input
                id="lookup-input"
                className="rc-input rc-mono"
                placeholder="e.g. RC-8F2K-19QX"
                value={recheckId}
                onChange={(e) => setRecheckId(e.target.value)}
                required
              />
              <small>
                Passports use high-entropy opaque IDs—never raw IMEIs or serial
                numbers—to protect buyer and seller privacy.
              </small>
            </div>
            <div>
              <button type="submit" className="btn-solid">
                Open device passport ↗
              </button>
            </div>
          </form>
        </div>

        <section style={{ marginTop: 36 }}>
          <div className="section-kicker">SEEDED PILOT EXAMPLES</div>
          <div className="rc-grid-3">
            {SAMPLE_PASSPORTS.map((sample) => (
              <Link
                key={sample.id}
                href={`/passport/${sample.id}`}
                className="rc-card rc-stack"
                style={{ gap: 10 }}
              >
                <span className="rc-badge rc-badge-neutral">{sample.id}</span>
                <strong style={{ fontSize: 15 }}>{sample.title}</strong>
                <p className="rc-sub" style={{ fontSize: 12 }}>
                  {sample.note}
                </p>
                <span className="rc-mono" style={{ color: "var(--purple)" }}>
                  Inspect passport →
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
