"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const checks = [
  ["Display & touch", "Screen, pixels and touch response"],
  ["Battery condition", "Health, charging and performance"],
  ["Cameras & audio", "Cameras, microphones and speakers"],
  ["Connectivity", "Wi-Fi, Bluetooth and mobile network"],
  ["Buttons & ports", "Power, volume and charging port"],
  ["Device identity", "Model and identifier consistency"],
];

export default function Home() {
  const router = useRouter();
  const [lookupId, setLookupId] = useState("");

  // Consent-based pilot waitlist state
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"buyer" | "seller" | "retailer" | "technician">("buyer");
  const [city, setCity] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function handleLookup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = lookupId.trim().toUpperCase();
    if (!cleaned) {
      router.push("/passport");
      return;
    }
    router.push(`/passport/${encodeURIComponent(cleaned)}`);
  }

  async function joinWaitlist(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatusMessage(null);
    if (!consentGiven) {
      setStatusMessage({
        type: "error",
        text: "Please tick the consent box so we can send you pilot updates.",
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          role,
          city: city.trim() || undefined,
          consentGiven,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: data.error || "Could not submit your request right now.",
        });
      } else {
        setStatusMessage({
          type: "success",
          text: data.message || "You're registered for the ReCheck Nigeria pilot.",
        });
        setEmail("");
        setCity("");
      }
    } catch {
      setStatusMessage({
        type: "error",
        text: "Network error submitting waitlist registration.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <SiteHeader />

      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" /> REAL WORLD UTILITY / VERIFIABLE DATA INFRASTRUCTURE
          </div>
          <h1>
            Buying used
            <br />
            shouldn’t feel like
            <br />
            <span>a leap of faith.</span>
          </h1>
          <p className="hero-lede">
            <strong>Consumer Protection &amp; Device Provenance Infrastructure.</strong>{" "}
            ReCheck is a Stellar-based device verification and provenance platform
            that gives used smartphones a verifiable digital history through
            independent inspections, cryptographic record commitments and Soroban
            smart contracts.
          </p>

          <form className="hero-lookup" onSubmit={handleLookup}>
            <label className="sr-only" htmlFor="hero-recheck-id">
              Enter ReCheck ID
            </label>
            <input
              id="hero-recheck-id"
              type="text"
              placeholder="Enter ReCheck ID (e.g. RC-8F2K-19QX)"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
            <button type="submit">Inspect passport ↗</button>
          </form>

          <div className="hero-actions">
            <Link className="button button-primary" href="/dashboard">
              Open workspace <span>↗</span>
            </Link>
            <Link className="text-link" href="/passport/RC-8F2K-19QX">
              View live sample passport <span>↗</span>
            </Link>
          </div>

          <div className="hero-proof">
            <div className="avatar-stack">
              <i>R</i>
              <i>✓</i>
              <i>+</i>
            </div>
            <span>For buyers, sellers, retailers and approved technicians</span>
          </div>
        </div>

        <div className="hero-art" aria-label="Illustration of a verified device passport">
          <div className="orbit orbit-one"></div>
          <div className="orbit orbit-two"></div>
          <div className="floating-label label-top">
            <span className="mini-check">✓</span>
            <span>
              <b>Inspection recorded</b>
              <small>Independent technician</small>
            </span>
          </div>
          <Link href="/passport/RC-8F2K-19QX" className="phone-card">
            <div className="phone-top">
              <span>DEVICE PASSPORT</span>
              <span className="live-dot">● LIVE PASSPORT</span>
            </div>
            <div className="phone-image">
              <Image
                src="/iphone-13-pro.jpg"
                alt="Front and rear of a Sierra Blue iPhone 13 Pro"
                width={612}
                height={448}
                className="phone-product-photo"
                priority
              />
            </div>
            <div className="device-name">
              <div>
                <small>REGISTERED DEVICE</small>
                <h3>iPhone 13 Pro</h3>
                <p>Sierra Blue · 256 GB</p>
              </div>
              <span className="verified-pill">
                <b>✓</b> Recorded
              </span>
            </div>
            <div className="phone-divider"></div>
            <div className="status-row">
              <span>Inspection status</span>
              <strong>
                <i></i> Independently inspected
              </strong>
            </div>
            <div className="status-row">
              <span>Record integrity</span>
              <strong>
                <i></i> Commitment verifiable
              </strong>
            </div>
            <div className="passport-footer">
              <span>
                RECHECK ID <b>RC-8F2K-19QX</b>
              </span>
              <span className="qr-mini">▦</span>
            </div>
          </Link>
          <div className="floating-label label-bottom">
            <span className="chain-icon">⌁</span>
            <span>
              <b>Record integrity confirmed</b>
              <small>Anchored on Stellar / Soroban</small>
            </span>
          </div>
          <div className="art-caption">A clearer picture, before you purchase.</div>
        </div>
      </section>

      <section className="ticker">
        <div className="ticker-track">
          <span>BUY WITH MORE CONFIDENCE</span>
          <b>✳</b>
          <span>INSPECT WITH CONTEXT</span>
          <b>✳</b>
          <span>KEEP A DEVICE HISTORY</span>
          <b>✳</b>
          <span>BUY WITH MORE CONFIDENCE</span>
          <b>✳</b>
          <span>INSPECT WITH CONTEXT</span>
          <b>✳</b>
        </div>
      </section>

      <section className="section wrap intro" id="how">
        <div className="section-kicker">01 / THE IDEA</div>
        <div className="intro-grid">
          <h2>
            A phone is more than
            <br />
            what you can <em>see.</em>
          </h2>
          <div>
            <p className="section-lede">
              A clean screen and a convincing story don’t tell you everything.
              ReCheck builds a shared device history that brings seller
              declarations, independent inspections and repair records into one
              verifiable passport.
            </p>
            <p className="muted">
              So buyers can ask better questions, honest sellers can show their
              work, and technicians can cryptographically sign the inspections
              they perform.
            </p>
          </div>
        </div>
        <div className="feature-grid">
          <article className="feature-card">
            <span className="feature-number">01</span>
            <div className="feature-icon icon-purple">⌕</div>
            <h3>Know what’s declared</h3>
            <p>
              See the details a seller has submitted, clearly labelled as
              seller-declared rather than independently verified.
            </p>
            <span className="feature-bottom">TRANSPARENT BY DESIGN ↗</span>
          </article>
          <article className="feature-card feature-dark">
            <span className="feature-number">02</span>
            <div className="feature-icon icon-lime">✓</div>
            <h3>See what was inspected</h3>
            <p>
              Understand which parts of a device were checked, who performed the
              inspection, its limitations and when it happened.
            </p>
            <span className="feature-bottom">EVIDENCE WITH CONTEXT ↗</span>
          </article>
          <article className="feature-card">
            <span className="feature-number">03</span>
            <div className="feature-icon icon-purple">↗</div>
            <h3>Follow its history</h3>
            <p>
              Build an append-only record of inspections, repairs, disputes and
              control transfers as the device changes hands.
            </p>
            <span className="feature-bottom">A RECORD THAT GROWS ↗</span>
          </article>
        </div>
      </section>

      <section className="passport-section" id="passport">
        <div className="wrap passport-grid">
          <div className="passport-copy">
            <div className="section-kicker light-kicker">
              02 / THE DEVICE PASSPORT
            </div>
            <h2>
              One scan.
              <br />
              <em>A clearer story.</em>
            </h2>
            <p>
              A ReCheck passport brings a device’s available records together in
              a simple page. Scan its QR code or enter its ReCheck ID to verify
              what has been recorded.
            </p>
            <ul className="passport-points">
              <li>
                <span>✓</span> Seller declarations and device details
              </li>
              <li>
                <span>✓</span> Signed independent inspection reports
              </li>
              <li>
                <span>✓</span> Recorded repairs and service history
              </li>
              <li>
                <span>✓</span> Digest verification &amp; Soroban commitment trail
              </li>
            </ul>
            <div className="rc-row">
              <Link className="button button-light" href="/passport/RC-8F2K-19QX">
                Open live passport <span>↗</span>
              </Link>
              <Link className="text-link" style={{ color: "#e6dfe8" }} href="/passport">
                Search another ID <span>↗</span>
              </Link>
            </div>
            <small className="disclaimer">
              Passports show provenance and cryptographic integrity—never a false
              guarantee of future condition or legal title.
            </small>
          </div>
          <div className="passport-demo">
            <div className="demo-head">
              <span>RECHECK / PASSPORT PREVIEW</span>
              <span className="demo-menu">•••</span>
            </div>
            <div className="demo-device">
              <div className="demo-phone">
                <Image
                  src="/iphone-13-pro.jpg"
                  alt="Rear of the Sierra Blue iPhone 13 Pro"
                  width={612}
                  height={448}
                  className="demo-phone-photo"
                />
              </div>
              <div>
                <span className="demo-label">DEVICE</span>
                <h3>iPhone 13 Pro</h3>
                <p>Sierra Blue · 256 GB</p>
                <span className="demo-id">RC-8F2K-19QX</span>
              </div>
            </div>
            <div className="demo-status">
              <div>
                <span className="demo-label">RECORD STATUS</span>
                <strong>
                  <i></i> Ed25519 signed &amp; hash-chained
                </strong>
              </div>
              <span className="demo-stamp">✓</span>
            </div>
            <div className="demo-timeline">
              <div className="timeline-item">
                <span className="timeline-dot"></span>
                <div>
                  <b>Independent inspection</b>
                  <small>Approved technician · Ikeja Device Lab</small>
                </div>
                <span className="timeline-tag">SIGNED</span>
              </div>
              <div className="timeline-item">
                <span className="timeline-dot muted-dot"></span>
                <div>
                  <b>Device registered</b>
                  <small>Retail partner · Lagos</small>
                </div>
                <span className="timeline-tag">DECLARED</span>
              </div>
            </div>
            <div className="demo-bottom">
              <span>RECORD COMMITMENTS</span>
              <b>STELLAR / SOROBAN</b>
            </div>
          </div>
        </div>
      </section>

      <section className="section wrap inspection-section">
        <div className="section-kicker">03 / INSPECTION, MADE CLEAR</div>
        <div className="inspection-grid">
          <div>
            <h2>
              Not just a badge.
              <br />
              <em>Show the checks.</em>
            </h2>
            <p className="section-lede">
              A useful inspection tells you what was tested, what passed, what
              needs attention and what could not be checked.
            </p>
            <p className="muted">
              ReCheck shows individual check outcomes, evidence hashes and
              explicit record states (`verified`, `declared`,
              `partially_verified`, `disputed`, `revoked`), never hiding context
              behind an opaque score.
            </p>
          </div>
          <div className="checks-panel">
            <div className="checks-heading">
              <span>INSPECTION CHECKLIST v1.0</span>
              <span>STRUCTURED</span>
            </div>
            {checks.map(([name, desc], i) => (
              <div className="check-item" key={name}>
                <span className="check-icon">{i === 1 ? "◒" : "✓"}</span>
                <div>
                  <b>{name}</b>
                  <small>{desc}</small>
                </div>
                <span className={i === 1 ? "check-state partial" : "check-state"}>
                  {i === 1 ? "PARTIAL" : "PASS"}
                </span>
              </div>
            ))}
            <div className="checks-note">
              Technicians sign canonical checklist digests with their approved
              Ed25519 issuer key.
            </div>
          </div>
        </div>
      </section>

      <section className="partner-section" id="partners">
        <div className="wrap partner-grid">
          <div>
            <div className="section-kicker light-kicker">
              04 / BUILT AS A NETWORK
            </div>
            <h2>
              Trust is a team
              <br />
              <em>effort.</em>
            </h2>
            <p>
              ReCheck brings the people around a device into one clearer
              process. Each participant has a role, and every record shows where
              it came from.
            </p>
            <div style={{ marginTop: 26 }}>
              <Link className="button button-light" href="/register">
                Create partner account <span>↗</span>
              </Link>
            </div>
          </div>
          <div className="partner-list">
            <article>
              <span className="partner-symbol">↗</span>
              <div>
                <h3>Buyers</h3>
                <p>
                  Scan a passport QR code, verify cryptographic record integrity
                  and raise a dispute when something doesn’t add up.
                </p>
              </div>
              <span className="partner-index">01</span>
            </article>
            <article>
              <span className="partner-symbol">＋</span>
              <div>
                <h3>Sellers &amp; retailers</h3>
                <p>
                  Register inventory with encrypted IMEI duplicate checks, print
                  passport QR labels and record control transfers.
                </p>
              </div>
              <span className="partner-index">02</span>
            </article>
            <article>
              <span className="partner-symbol">⌁</span>
              <div>
                <h3>Technicians</h3>
                <p>
                  Complete versioned hardware checklists, attach private
                  evidence and sign reports under an approved issuer identity.
                </p>
              </div>
              <span className="partner-index">03</span>
            </article>
          </div>
        </div>
      </section>

      <section className="section wrap trust-section" id="trust">
        <div className="section-kicker">05 / TRUST &amp; PRIVACY</div>
        <div className="trust-grid">
          <h2>
            Verifiable records.
            <br />
            <em>Private by default.</em>
          </h2>
          <div>
            <p className="section-lede">
              ReCheck uses Stellar and Soroban to anchor cryptographic
              commitments to device records, making later tampering or silent
              omission detectable.
            </p>
            <p className="muted">
              Raw IMEIs, serial numbers, personal information and inspection
              photos stay encrypted off-chain. A verified commitment confirms
              integrity and issuer signature; it does not guarantee device
              condition, legal ownership or the honesty of an inspection.
            </p>
            <div className="trust-chips">
              <span>STELLAR / SOROBAN</span>
              <span>AES-256-GCM + KEYED HMAC</span>
              <span>APPEND-ONLY HISTORY</span>
            </div>
          </div>
        </div>
      </section>

      <section className="early-section" id="early-access">
        <div className="wrap early-inner">
          <div className="section-kicker light-kicker">
            06 / JOIN THE NIGERIA PILOT
          </div>
          <h2>
            Make your next
            <br />
            device purchase a
            <br />
            <em>more informed one.</em>
          </h2>
          <p>
            We’re onboarding early buyers, independent technicians and used-phone
            retailers in Lagos, Abuja and Port Harcourt. Leave your details with
            explicit consent to participate.
          </p>

          <form className="waitlist-card rc-stack" onSubmit={joinWaitlist}>
            <div className="rc-grid-2">
              <div className="rc-field">
                <label htmlFor="waitlist-email">Email address</label>
                <input
                  id="waitlist-email"
                  className="rc-input"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="rc-field">
                <label htmlFor="waitlist-role">I am joining as a</label>
                <select
                  id="waitlist-role"
                  className="rc-select"
                  value={role}
                  onChange={(e) =>
                    setRole(
                      e.target.value as
                        | "buyer"
                        | "seller"
                        | "retailer"
                        | "technician"
                    )
                  }
                >
                  <option value="buyer">Buyer</option>
                  <option value="seller">Individual seller</option>
                  <option value="retailer">Phone retailer / store</option>
                  <option value="technician">Independent technician / lab</option>
                </select>
              </div>
            </div>

            <div className="rc-field">
              <label htmlFor="waitlist-city">City (optional)</label>
              <input
                id="waitlist-city"
                className="rc-input"
                type="text"
                placeholder="e.g. Ikeja, Lagos"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>

            <label className="rc-checkbox">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
              />
              <span>
                I consent to ReCheck storing my email and role to contact me
                about the Nigeria pilot in line with the{" "}
                <Link
                  href="/privacy"
                  style={{ textDecoration: "underline", color: "var(--purple)" }}
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            {statusMessage && (
              <div
                className={`rc-alert ${
                  statusMessage.type === "success"
                    ? "rc-alert-success"
                    : "rc-alert-error"
                }`}
              >
                {statusMessage.text}
              </div>
            )}

            <button
              type="submit"
              className="btn-solid"
              disabled={submitting}
            >
              {submitting ? "Submitting…" : "Join the Nigeria pilot ↗"}
            </button>
          </form>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
