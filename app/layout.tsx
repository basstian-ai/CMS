import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getSite, publicOrigin } from "../lib/site";
import "./theme.css";
import "./globals.css";
export const dynamic = "force-dynamic";
export function generateMetadata(): Metadata {
  const name = getSite() === "skole" ? "Bykirken Kulturskole" : "Bykirken";
  return {
    metadataBase: new URL(publicOrigin()),
    title: { default: name, template: "%s · " + name },
    robots:
      process.env.VERCEL_ENV === "preview"
        ? { index: false, follow: false }
        : undefined,
  };
}
export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="nb" data-site={getSite()}>
      <body>{children}</body>
    </html>
  );
}
