import type { Metadata } from "next";
import { getSite } from "../../lib/site";
import AdminShell from "./forhandsvisning/admin-shell";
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
  return <AdminShell site={getSite()}>{children}</AdminShell>;
}
