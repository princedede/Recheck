"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: "BUYER" | "SELLER" | "RETAILER" | "TECHNICIAN" | "ADMIN";
  issuers?: Array<{
    id: string;
    issuerCode: string;
    issuerType: string;
    displayName: string;
    status: string;
  }>;
}

export function SiteHeader({ showAnnouncement = true }: { showAnnouncement?: boolean }) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("recheck-theme");
    const prefersDark = savedTheme === "dark";
    document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
    setDarkMode(prefersDark);

    fetch("/api/v1/auth/me")
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((data) => setUser(data.user ?? null))
      .catch(() => {});
  }, []);

  function toggleTheme() {
    const nextTheme = darkMode ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    window.localStorage.setItem("recheck-theme", nextTheme);
    setDarkMode(nextTheme === "dark");
  }

  async function handleLogout() {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/");
    router.refresh();
  }

  return (
    <>
      {showAnnouncement && (
        <div className="announcement">
          <span className="announcement-dot" /> Building a more transparent second-hand device market · Nigeria Pilot{" "}
          <span className="announcement-arrow">↗</span>
        </div>
      )}
      <header className="nav wrap">
        <Link className="brand" href="/" aria-label="ReCheck home">
          <span className="brand-mark">
            r<span>✓</span>
          </span>
          <span>
            recheck<span className="brand-period">.</span>
          </span>
        </Link>

        <button
          className="menu-toggle"
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
        >
          {menuOpen ? "✕" : "☰"}
        </button>

        <nav className={menuOpen ? "nav-links open" : "nav-links"}>
          <Link href="/#how" onClick={() => setMenuOpen(false)}>
            How it works
          </Link>
          <Link href="/passport" onClick={() => setMenuOpen(false)}>
            Passport lookup
          </Link>
          <Link href="/dashboard" onClick={() => setMenuOpen(false)}>
            Workspace
          </Link>
          <Link href="/privacy" onClick={() => setMenuOpen(false)}>
            Trust &amp; privacy
          </Link>
        </nav>

        <div className="nav-actions">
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

          {user ? (
            <>
              <Link className="nav-user-pill" href="/dashboard">
                <span>{user.fullName.split(" ")[0]}</span>
                <span className="nav-role-tag">{user.role}</span>
              </Link>
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={handleLogout}
              >
                Sign out
              </button>
            </>
          ) : (
            <Link className="nav-cta" href="/login">
              Sign in <span>↗</span>
            </Link>
          )}
        </div>
      </header>
    </>
  );
}
