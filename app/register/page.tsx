"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"BUYER" | "SELLER" | "RETAILER" | "TECHNICIAN">("SELLER");
  const [organizationName, setOrganizationName] = useState("");
  const [city, setCity] = useState("Lagos");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email,
          phone: phone || undefined,
          password,
          role,
          organizationName: organizationName || undefined,
          city: city || undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Registration failed.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      setError("Network error during registration.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap">
        <div className="rc-card rc-stack" style={{ maxWidth: 640, margin: "0 auto" }}>
          <div>
            <div className="section-kicker" style={{ marginBottom: 8 }}>
              CREATE ACCOUNT
            </div>
            <h1 style={{ fontSize: 34, margin: "0 0 8px" }}>
              Join the ReCheck network
            </h1>
            <p className="rc-sub">
              Technicians and retail partners receive an Ed25519 issuer keypair
              in <span className="rc-mono">PENDING</span> state until reviewed
              and approved by a ReCheck administrator.
            </p>
          </div>

          <form className="rc-stack" onSubmit={handleSubmit}>
            <div className="rc-grid-2">
              <div className="rc-field">
                <label htmlFor="reg-name">Full name</label>
                <input
                  id="reg-name"
                  className="rc-input"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Chinedu Eze"
                />
              </div>
              <div className="rc-field">
                <label htmlFor="reg-role">Account role</label>
                <select
                  id="reg-role"
                  className="rc-select"
                  value={role}
                  onChange={(e) =>
                    setRole(
                      e.target.value as
                        | "BUYER"
                        | "SELLER"
                        | "RETAILER"
                        | "TECHNICIAN"
                    )
                  }
                >
                  <option value="BUYER">Buyer</option>
                  <option value="SELLER">Individual seller</option>
                  <option value="RETAILER">Used-phone retailer</option>
                  <option value="TECHNICIAN">Independent technician</option>
                </select>
              </div>
            </div>

            <div className="rc-grid-2">
              <div className="rc-field">
                <label htmlFor="reg-email">Email address</label>
                <input
                  id="reg-email"
                  className="rc-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div className="rc-field">
                <label htmlFor="reg-phone">Phone (optional)</label>
                <input
                  id="reg-phone"
                  className="rc-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234 800 000 0000"
                />
              </div>
            </div>

            {(role === "RETAILER" || role === "TECHNICIAN") && (
              <div className="rc-grid-2">
                <div className="rc-field">
                  <label htmlFor="reg-org">
                    {role === "RETAILER"
                      ? "Store / organization name"
                      : "Lab / workshop name (optional)"}
                  </label>
                  <input
                    id="reg-org"
                    className="rc-input"
                    required={role === "RETAILER"}
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="e.g. Ikeja Independent Device Lab"
                  />
                </div>
                <div className="rc-field">
                  <label htmlFor="reg-city">City</label>
                  <input
                    id="reg-city"
                    className="rc-input"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lagos"
                  />
                </div>
              </div>
            )}

            <div className="rc-field">
              <label htmlFor="reg-pass">Password (min 8 characters)</label>
              <input
                id="reg-pass"
                className="rc-input"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {error && <div className="rc-alert rc-alert-error">{error}</div>}

            <button type="submit" className="btn-solid" disabled={loading}>
              {loading ? "Creating account…" : "Create account ↗"}
            </button>
          </form>

          <p className="rc-sub" style={{ fontSize: 13 }}>
            Already have an account?{" "}
            <Link href="/login" style={{ color: "var(--purple)", fontWeight: 600 }}>
              Sign in →
            </Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
