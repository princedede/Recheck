import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export default function ContactPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap rc-stack">
        <div className="rc-page-head">
          <div>
            <div className="section-kicker">CONTACT &amp; NIGERIA PILOT</div>
            <h1>Work with ReCheck</h1>
            <p className="rc-sub">
              We are partnering with independent diagnostic technicians,
              reputable used-smartphone retailers, and consumer advocacy groups
              starting in Lagos, Abuja and Port Harcourt.
            </p>
          </div>
        </div>

        <div className="rc-grid-3">
          <div className="rc-card rc-stack">
            <span className="rc-badge rc-badge-neutral">GENERAL &amp; PILOT</span>
            <h3 style={{ margin: 0 }}>hello@recheck.ng</h3>
            <p className="rc-sub" style={{ fontSize: 13 }}>
              Pilot onboarding for smartphone stores, trade-in desks, and
              marketplace partners in Nigeria.
            </p>
            <a href="mailto:hello@recheck.ng" className="btn-ghost btn-sm">
              Send email ↗
            </a>
          </div>

          <div className="rc-card rc-stack">
            <span className="rc-badge rc-badge-neutral">TECHNICIAN ISSUERS</span>
            <h3 style={{ margin: 0 }}>issuers@recheck.ng</h3>
            <p className="rc-sub" style={{ fontSize: 13 }}>
              Apply for independent technician verification, key custody setup,
              and checklist calibration.
            </p>
            <Link href="/register" className="btn-ghost btn-sm">
              Register as technician ↗
            </Link>
          </div>

          <div className="rc-card rc-stack">
            <span className="rc-badge rc-badge-neutral">PRIVACY &amp; DISPUTES</span>
            <h3 style={{ margin: 0 }}>privacy@recheck.ng</h3>
            <p className="rc-sub" style={{ fontSize: 13 }}>
              Report compromised issuer keys, escalate disputes, or request
              waitlist/account data deletion under NDPA.
            </p>
            <Link href="/privacy" className="btn-ghost btn-sm">
              Read privacy policy ↗
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
