"use client";

import { useEffect, useState } from "react";

const checks = [
  ["Display & touch", "Screen, pixels and touch response"],
  ["Battery condition", "Health, charging and performance"],
  ["Cameras & audio", "Cameras, microphones and speakers"],
  ["Connectivity", "Wi-Fi, Bluetooth and mobile network"],
  ["Buttons & ports", "Power, volume and charging port"],
  ["Device identity", "Model and identifier consistency"],
];

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("recheck-theme");
    const prefersDark = savedTheme === "dark";
    document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
    setDarkMode(prefersDark);
  }, []);

  function toggleTheme() {
    const nextTheme = darkMode ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("recheck-theme", nextTheme);
    setDarkMode(nextTheme === "dark");
  }

  function join(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (email.trim()) setSubmitted(true);
  }
  return (
    <main>
      <div className="announcement"><span className="announcement-dot" /> Building a more transparent second-hand device market <span className="announcement-arrow">↗</span></div>
      <header className="nav wrap">
        <a className="brand" href="#" aria-label="ReCheck home"><span className="brand-mark">r<span>✓</span></span><span>recheck<span className="brand-period">.</span></span></a>
        <button className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation">{menuOpen ? "✕" : "☰"}</button>
        <nav className={menuOpen ? "nav-links open" : "nav-links"}>
          <a href="#how">How it works</a><a href="#passport">Device passport</a><a href="#partners">For partners</a><a href="#trust">Trust & privacy</a>
        </nav>
        <button
          className="theme-toggle"
          type="button"
          onClick={toggleTheme}
          aria-label={darkMode ? "Switch to day mode" : "Switch to night mode"}
          aria-pressed={darkMode}
          title={darkMode ? "Switch to day mode" : "Switch to night mode"}
        >
          <span aria-hidden="true">{darkMode ? "☀" : "☾"}</span>
        </button>
        <a className="nav-cta" href="#early-access">Get early access <span>↗</span></a>
      </header>

      <section className="hero wrap">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> THE STORY BEHIND EVERY DEVICE</div>
          <h1>Buying used<br/>shouldn’t feel like<br/><span>a leap of faith.</span></h1>
          <p className="hero-lede">Every device has a story. ReCheck helps make that story easier to see, with independent inspections and a verifiable record of a device’s journey.</p>
          <div className="hero-actions"><a className="button button-primary" href="#how">Discover ReCheck <span>↗</span></a><a className="text-link" href="#passport">Explore a sample passport <span>↓</span></a></div>
          <div className="hero-proof"><div className="avatar-stack"><i>R</i><i>✓</i><i>+</i></div><span>For buyers, sellers and trusted technicians</span></div>
        </div>
        <div className="hero-art" aria-label="Illustration of a verified device passport">
          <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
          <div className="floating-label label-top"><span className="mini-check">✓</span><span><b>Inspection recorded</b><small>Independent technician</small></span></div>
          <div className="phone-card">
            <div className="phone-top"><span>DEVICE PASSPORT</span><span className="live-dot">● LIVE PREVIEW</span></div>
            <div className="phone-image"><div className="phone-back"><div className="camera camera-a"></div><div className="camera camera-b"></div><div className="camera camera-c"></div><div className="flash"></div><div className="phone-logo">◉</div></div></div>
            <div className="device-name"><div><small>REGISTERED DEVICE</small><h3>iPhone 13 Pro</h3><p>Graphite · 256 GB</p></div><span className="verified-pill"><b>✓</b> Recorded</span></div>
            <div className="phone-divider"></div>
            <div className="status-row"><span>Inspection status</span><strong><i></i> Independently inspected</strong></div>
            <div className="status-row"><span>Record integrity</span><strong><i></i> Commitment confirmed</strong></div>
            <div className="passport-footer"><span>RECHECK ID <b>RC-8F2K-19QX</b></span><span className="qr-mini">▦</span></div>
          </div>
          <div className="floating-label label-bottom"><span className="chain-icon">⌁</span><span><b>Record integrity confirmed</b><small>Anchored on Stellar</small></span></div>
          <div className="art-caption">A clearer picture, before you purchase.</div>
        </div>
      </section>

      <section className="ticker"><div className="ticker-track"><span>BUY WITH MORE CONFIDENCE</span><b>✳</b><span>INSPECT WITH CONTEXT</span><b>✳</b><span>KEEP A DEVICE HISTORY</span><b>✳</b><span>BUY WITH MORE CONFIDENCE</span><b>✳</b><span>INSPECT WITH CONTEXT</span><b>✳</b></div></section>

      <section className="section wrap intro" id="how">
        <div className="section-kicker">01 / THE IDEA</div>
        <div className="intro-grid"><h2>A phone is more than<br/>what you can <em>see.</em></h2><div><p className="section-lede">A clean screen and a convincing story don’t tell you everything. ReCheck is building a shared device history that brings seller declarations, independent inspections and repair records into one place.</p><p className="muted">So buyers can ask better questions, honest sellers can show their work, and technicians can stand behind the inspections they perform.</p></div></div>
        <div className="feature-grid">
          <article className="feature-card"><span className="feature-number">01</span><div className="feature-icon icon-purple">⌕</div><h3>Know what’s declared</h3><p>See the details a seller has submitted, clearly labelled as seller-declared rather than independently verified.</p><span className="feature-bottom">TRANSPARENT BY DESIGN ↗</span></article>
          <article className="feature-card feature-dark"><span className="feature-number">02</span><div className="feature-icon icon-lime">✓</div><h3>See what was inspected</h3><p>Understand which parts of a device were checked, who performed the inspection and when it happened.</p><span className="feature-bottom">EVIDENCE WITH CONTEXT ↗</span></article>
          <article className="feature-card"><span className="feature-number">03</span><div className="feature-icon icon-purple">↗</div><h3>Follow its history</h3><p>Build a continuing record of inspections, repairs and passport control changes as the device changes hands.</p><span className="feature-bottom">A RECORD THAT GROWS ↗</span></article>
        </div>
      </section>

      <section className="passport-section" id="passport"><div className="wrap passport-grid">
        <div className="passport-copy"><div className="section-kicker light-kicker">02 / THE DEVICE PASSPORT</div><h2>One scan.<br/><em>A clearer story.</em></h2><p>A ReCheck passport brings a device’s available records together in a simple page. Scan its QR code or enter its ReCheck ID to see what has been recorded.</p><ul className="passport-points"><li><span>✓</span> Seller declarations and device details</li><li><span>✓</span> Independent inspection reports</li><li><span>✓</span> Recorded repairs and service history</li><li><span>✓</span> Record status and verification trail</li></ul><a className="button button-light" href="#early-access">Be part of the first pilot <span>↗</span></a><small className="disclaimer">Illustrative preview. Live device lookups are not available yet.</small></div>
        <div className="passport-demo"><div className="demo-head"><span>RECHECK / PASSPORT PREVIEW</span><span className="demo-menu">•••</span></div><div className="demo-device"><div className="demo-phone"><div className="demo-cam"></div><div className="demo-cam second"></div><div className="demo-lens"></div></div><div><span className="demo-label">DEVICE</span><h3>iPhone 13 Pro</h3><p>Graphite · 256 GB</p><span className="demo-id">RC-8F2K-19QX</span></div></div><div className="demo-status"><div><span className="demo-label">RECORD STATUS</span><strong><i></i> Integrity confirmed</strong></div><span className="demo-stamp">✓</span></div><div className="demo-timeline"><div className="timeline-item"><span className="timeline-dot"></span><div><b>Independent inspection</b><small>Approved technician · 12 Dec 2026</small></div><span className="timeline-tag">RECORDED</span></div><div className="timeline-item"><span className="timeline-dot muted-dot"></span><div><b>Device registered</b><small>Retail partner · 10 Dec 2026</small></div><span className="timeline-tag">DECLARED</span></div></div><div className="demo-bottom"><span>RECORD COMMITMENTS</span><b>STELLAR / SOROBAN</b></div></div>
      </div></section>

      <section className="section wrap inspection-section"><div className="section-kicker">03 / INSPECTION, MADE CLEAR</div><div className="inspection-grid"><div><h2>Not just a badge.<br/><em>Show the checks.</em></h2><p className="section-lede">A useful inspection tells you what was tested, what passed, what needs attention and what could not be checked.</p><p className="muted">ReCheck is designed to show individual evidence and verification states, not hide everything behind one unexplained score.</p></div><div className="checks-panel"><div className="checks-heading"><span>INSPECTION CHECKLIST</span><span>EXAMPLE</span></div>{checks.map(([name,desc],i)=><div className="check-item" key={name}><span className="check-icon">{i===1?"◒":"✓"}</span><div><b>{name}</b><small>{desc}</small></div><span className={i===1?"check-state partial":"check-state"}>{i===1?"PARTIAL":"CHECKED"}</span></div>)}<div className="checks-note">Example checklist only. Results depend on the actual inspection performed.</div></div></div></section>

      <section className="partner-section" id="partners"><div className="wrap partner-grid"><div><div className="section-kicker light-kicker">04 / BUILT AS A NETWORK</div><h2>Trust is a team<br/><em>effort.</em></h2><p>ReCheck brings the people around a device into one clearer process. Each participant has a role, and every record shows where it came from.</p></div><div className="partner-list"><article><span className="partner-symbol">↗</span><div><h3>Buyers</h3><p>Scan a passport, review available evidence and raise a concern when something doesn’t add up.</p></div><span className="partner-index">01</span></article><article><span className="partner-symbol">＋</span><div><h3>Sellers & retailers</h3><p>Register devices and share clear declarations with prospective buyers.</p></div><span className="partner-index">02</span></article><article><span className="partner-symbol">⌁</span><div><h3>Technicians</h3><p>Complete structured inspections and sign reports under an approved issuer identity.</p></div><span className="partner-index">03</span></article></div></div></section>

      <section className="section wrap trust-section" id="trust"><div className="section-kicker">05 / TRUST & PRIVACY</div><div className="trust-grid"><h2>Verifiable records.<br/><em>Private by default.</em></h2><div><p className="section-lede">ReCheck uses Stellar and Soroban to anchor cryptographic commitments to device records, helping make later tampering detectable.</p><p className="muted">Sensitive identifiers and personal information are kept off the public blockchain. A verified record confirms its integrity and issuer signature; it does not guarantee a device’s condition, legal ownership or the honesty of an inspection.</p><div className="trust-chips"><span>STELLAR NETWORK</span><span>PRIVATE IDENTIFIERS</span><span>APPEND-ONLY HISTORY</span></div></div></div></section>

      <section className="early-section" id="early-access"><div className="wrap early-inner"><div className="section-kicker light-kicker">06 / HELP SHAPE THE PILOT</div><h2>Make your next<br/>device purchase a<br/><em>more informed one.</em></h2><p>We’re preparing an early pilot with buyers, independent technicians and used-phone retailers in Nigeria. Leave your email and tell us you’d like to be involved.</p><form className="waitlist-form" onSubmit={join}><label className="sr-only" htmlFor="email">Email address</label><input id="email" type="email" required placeholder="Your email address" value={email} onChange={e=>setEmail(e.target.value)} /><button type="submit">{submitted?"You're on the list ✓":"Get early access ↗"}</button></form><small className="form-note">{submitted?"Thanks for your interest. The waitlist form is a visual prototype and has not sent your details.":"This is an early expression of interest. No spam, just meaningful updates."}</small></div></section>

      <footer className="footer"><div className="wrap footer-top"><a className="brand footer-brand" href="#"><span className="brand-mark">r<span>✓</span></span><span>recheck<span className="brand-period">.</span></span></a><p>Every device has a story.<br/>Make yours verifiable.</p><div className="footer-links"><a href="#how">How it works</a><a href="#passport">Device passport</a><a href="#partners">Partner with us</a><a href="mailto:hello@recheck.ng">Contact</a></div></div><div className="wrap footer-bottom"><span>© 2026 RECHECK. BUILT FOR MORE TRANSPARENT DEVICE HISTORY.</span><span>AN EARLY PRODUCT CONCEPT · NIGERIA</span></div></footer>
    </main>
  );
}