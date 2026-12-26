"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@recheck.ng", desc: "Approve issuers, disputes, outbox" },
  { role: "Technician", email: "tech@recheck.ng", desc: "Approved issuer ISS-TECH-NG01" },
  { role: "Retailer", email: "retailer@recheck.ng", desc: "Certified inventory & repairs" },
  { role: "Seller", email: "seller@recheck.ng", desc: "Register & transfer devices" },
  { role: "Buyer", email: "buyer@recheck.ng", desc: "Accept transfers & raise disputes" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submitLogin(targetEmail: string, targetPassword: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Sign in failed.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Network error connecting to ReCheck API.");
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin(email, password);
  }

  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap">
        <div className="rc-grid-2" style={{ alignItems: "start" }}>
          <div className="rc-card rc-stack">
            <div>
              <div className="section-kicker" style={{ marginBottom: 8 }}>
                PARTNER &amp; USER ACCESS
              </div>
              <h1 style={{ fontSize: 34, margin: "0 0 8px" }}>Sign in to ReCheck</h1>
              <p className="rc-sub">
                Access your device registry, technician inspection checklists,
                transfers, or administrative governance console.
              </p>
            </div>

            <form className="rc-stack" onSubmit={handleFormSubmit}>
              <div className="rc-field">
                <label htmlFor="login-email">Email address</label>
                <input
                  id="login-email"
                  className="rc-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@recheck.ng"
                />
              </div>

              <div className="rc-field">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  className="rc-input"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>

              {error && <div className="rc-alert rc-alert-error">{error}</div>}

              <button type="submit" className="btn-solid" disabled={loading}>
                {loading ? "Signing in…" : "Sign in ↗"}
              </button>
            </form>

            <p className="rc-sub" style={{ fontSize: 13 }}>
              New to the pilot?{" "}
              <Link
                href="/register"
                style={{ color: "var(--purple)", fontWeight: 600 }}
              >
                Create an account →
              </Link>
            </p>
          </div>

          <div className="rc-card-muted rc-stack">
            <div>
              <div className="section-kicker" style={{ marginBottom: 8 }}>
                SEEDED PILOT DEMO ACCOUNTS
              </div>
              <h2 style={{ fontSize: 22, margin: "0 0 8px" }}>
                Quick role switching
              </h2>
              <p className="rc-sub" style={{ fontSize: 13 }}>
                After running <span className="rc-mono">npm run db:seed</span>,
                click any role below to fill its seeded credentials (password:{" "}
                <span className="rc-mono">RecheckPilot2026!</span>).
              </p>
            </div>

            <div className="demo-accounts-grid">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-account-btn"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("RecheckPilot2026!");
                  }}
                >
                  <strong>{acc.role}</strong>
                  <small>{acc.email}</small>
                  <small>{acc.desc}</small>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
