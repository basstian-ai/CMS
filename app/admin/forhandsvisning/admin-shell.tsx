"use client";

import type { ReactNode } from "react";
import { useSelectedLayoutSegment } from "next/navigation";
import type { Site } from "../../../lib/types";

export default function AdminShell({
  site,
  children,
}: {
  site: Site;
  children: ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  if (segment === "forhandsvisning") return children;

  return (
    <div className="bk-admin">
      <a className="bk-admin-skip" href="#redaksjonsinnhold">
        Til innhold
      </a>
      <header className="bk-bar">
        <div className="bk-bar-inner">
          <a href="/admin">Redaksjonen</a>
          <span className="bk-site-name">
            {site === "kirke" ? "Bykirken" : "Bykirken Kulturskole"}
          </span>
          <a href="/">Til nettstedet ↗</a>
        </div>
      </header>
      <main id="redaksjonsinnhold" className="bk-editor-main">
        {children}
      </main>
    </div>
  );
}
