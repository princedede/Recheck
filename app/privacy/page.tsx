import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function PrivacyPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap rc-stack">
        <div className="rc-page-head">
          <div>
            <div className="section-kicker">PRIVACY, SECURITY &amp; TRUST BOUNDARIES</div>
            <h1>Privacy by default. Honest about limits.</h1>
            <p className="rc-sub">
              ReCheck is designed around strict data minimization, encrypted
              off-chain storage for sensitive hardware identifiers, and plain
              communication about what cryptographic verification proves—and what
              it cannot prove.
            </p>
          </div>
        </div>

        <div className="rc-grid-2">
          <div className="rc-card rc-stack">
            <h2 style={{ fontSize: 22, margin: 0 }}>What stays off-chain &amp; private</h2>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, fontSize: 14 }}>
              <li>
                <strong>Raw IMEI &amp; serial numbers:</strong> Encrypted at rest
                using AES-256-GCM. Duplicate matching uses keyed HMAC-SHA256 with
                a server-held secret—never a plain hash vulnerable to offline
                enumeration.
              </li>
              <li>
                <strong>Personal data:</strong> Names, emails, phone numbers and
                waitlist entries are stored in PostgreSQL with explicit consent
                and are never written to Stellar or exposed on public passports.
              </li>
              <li>
                <strong>Evidence media:</strong> Uploaded photos and diagnostic
                PDFs are stored in private storage with SHA-256 content hashes
                and accessed via short-lived signed URLs.
              </li>
            </ul>
          </div>

          <div className="rc-card rc-stack">
            <h2 style={{ fontSize: 22, margin: 0 }}>What is anchored on Stellar / Soroban</h2>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, fontSize: 14 }}>
              <li>
                <strong>Opaque device ID hash:</strong> SHA-256 of the random
                opaque ReCheck ID (never derived from IMEI or serial).
              </li>
              <li>
                <strong>Canonical event digests:</strong> 32-byte SHA-256 digests
                chained to the previous event digest so silent edits or deletions
                are detectable.
              </li>
              <li>
                <strong>Issuer authorization state:</strong> Opaque issuer ID
                hash, Ed25519 public key, and active/suspended/revoked status.
              </li>
            </ul>
          </div>
        </div>

        <section className="rc-card rc-stack">
          <div className="section-kicker" style={{ marginBottom: 0 }}>
            INTEGRITY &amp; TRUST MODEL
          </div>
          <div className="rc-table-wrap">
            <table className="rc-table">
              <thead>
                <tr>
                  <th>Mechanism</th>
                  <th>What it supports</th>
                  <th>What it does NOT prove</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>Seller declaration</strong></td>
                  <td>Who submitted a claim and when it was recorded.</td>
                  <td>That the seller’s claim is factually accurate.</td>
                </tr>
                <tr>
                  <td><strong>Technician Ed25519 signature</strong></td>
                  <td>A specific authorized issuer key signed a canonical report digest.</td>
                  <td>That the technician was honest or tested every unseen fault.</td>
                </tr>
                <tr>
                  <td><strong>Soroban hash commitment</strong></td>
                  <td>The committed record has not been altered or omitted since anchoring.</td>
                  <td>That the underlying device is genuine or defect-free.</td>
                </tr>
                <tr>
                  <td><strong>Recorded control transfer</strong></td>
                  <td>Sender and recipient attested a passport handover event.</td>
                  <td>Definitive legal ownership title without receipts and legal proof.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="rc-card-muted">
          <h3 style={{ marginBottom: 8 }}>Data retention &amp; consent rights</h3>
          <p className="rc-sub" style={{ maxWidth: "100%" }}>
            Waitlist emails are collected solely with opt-in consent for Nigeria
            pilot updates and can be deleted at any time by writing to{" "}
            <a
              href="mailto:privacy@recheck.ng"
              style={{ color: "var(--purple)", textDecoration: "underline" }}
            >
              privacy@recheck.ng
            </a>
            . Evidence files carry a default 3-year retention window subject to
            dispute holds and applicable Nigerian Data Protection Act (NDPA)
            requirements.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
