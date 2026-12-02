"use client";

import type { ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import { Logo } from "../../../components/logo";
import type { Site } from "../../../lib/types";

const destinations = [
  { segment: null, href: "/admin", label: "Oversikt", icon: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z" },
  { segment: "filer", href: "/admin/filer", label: "Mediebibliotek", icon: "M3 4h18v16H3z M3 17l6-6 4 4 3-3 5 5 M15 8h2" },
  { segment: "kalender", href: "/admin/kalender", label: "Kalenderimport", icon: "M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18" },
  { segment: "brukere", href: "/admin/brukere", label: "Brukere", icon: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M22 21v-2a4 4 0 0 0-3-4 M17 3a4 4 0 0 1 0 8" },
];

export default function AdminShell({ site, sermonOnly, manageUsers, children }: {
  site: Site;
  sermonOnly: boolean;
  manageUsers: boolean;
  children: ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  if (segment === "forhandsvisning") return children;
  const showNavigation = segment !== "login" && segment !== "assistent";

  return (
    <div className={"bk-admin " + (showNavigation ? "bk-workspace" : "bk-entry")}>
      <a className="bk-admin-skip" href="#redaksjonsinnhold">Til innhold</a>
      <header className="bk-admin-rail">
        <a className="bk-admin-brand" href="/"><Logo site={site} /></a>
        <span className="bk-rail-title">Redaksjonen</span>
        {showNavigation && (
          <nav aria-label="Redaksjonen">
            {destinations.filter(item => {
              if (item.segment === "kalender") return site === "kirke" && !sermonOnly;
              if (item.segment === "brukere") return manageUsers;
              return true;
            }).map(item => (
              <a key={item.href} href={item.href} aria-current={item.segment === segment ? "page" : undefined}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round">
                  <path d={item.icon} />
                </svg>
                {item.label}
              </a>
            ))}
          </nav>
        )}
        <a className="bk-view-site" href="/">Til nettstedet</a>
      </header>
      <main id="redaksjonsinnhold" tabIndex={-1} className="bk-editor-main">{children}</main>
    </div>
  );
}
