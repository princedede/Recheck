import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="footer">
      <div className="wrap footer-top">
        <Link className="brand footer-brand" href="/">
          <span className="brand-mark">
            r<span>✓</span>
          </span>
          <span>
            recheck<span className="brand-period">.</span>
          </span>
        </Link>
        <p>
          Every device has a story.
          <br />
          Make yours verifiable.
        </p>
        <div className="footer-links">
          <Link href="/passport">Passport lookup</Link>
          <Link href="/dashboard">Partner workspace</Link>
          <Link href="/privacy">Privacy &amp; trust model</Link>
          <Link href="/contact">Contact &amp; pilot</Link>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>© 2026 RECHECK. BUILT FOR MORE TRANSPARENT DEVICE HISTORY.</span>
        <span>USED SMARTPHONES PILOT · NIGERIA</span>
      </div>
    </footer>
  );
}
