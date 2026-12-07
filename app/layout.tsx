import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Linengrass Telemetry",
  description: "Agent, skill and harness telemetry for Linengrass",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="shell topbar-inner">
            <div className="topbar-left">
              <Link className="brand" href="/">
                <span className="brand-mark">LG</span>
                <span className="brand-name">Linengrass</span>
                <span className="brand-div">/</span>
                <span className="brand-section">telemetry</span>
              </Link>
              <nav className="topnav">
                <Link className="topnav-link" href="/">
                  Sessions
                </Link>
                <Link className="topnav-link" href="/analytics">
                  Analytics
                </Link>
              </nav>
            </div>
            <div className="topbar-right">
              <span className="live-dot" />
              <span className="topbar-note">internal · agent runs</span>
            </div>
          </div>
        </header>
        {children}
        <footer className="footer shell">
          <span>Linengrass telemetry</span>
          <span className="dim">POST /api/telemetry · Postgres · Next.js</span>
        </footer>
      </body>
    </html>
  );
}
