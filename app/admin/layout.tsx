import type { Metadata } from "next";
import { getSite } from "../../lib/site";
import "./redaksjon.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Redaksjonen · Bykirken",
  robots: { index: false, follow: false },
};
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bk-admin">
      <header className="bk-bar">
        <a href="/admin">Redaksjonen</a>
        <span>
          {getSite() === "kirke" ? "Bykirken" : "Bykirken Kulturskole"}
        </span>
        <a href="/">Til nettstedet ↗</a>
      </header>
      <main className="bk-editor-main">{children}</main>
    </div>
  );
}
