import type { Metadata } from "next";
import { currentEditor } from "../../lib/cms/auth";
import { getSite } from "../../lib/site";
import AdminShell from "./forhandsvisning/admin-shell";
import "./redaksjon.css";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Redaksjonen",
  robots: { index: false, follow: false },
};
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const site = getSite();
  const user = await currentEditor(site);
  return (
    <AdminShell site={site} sermonOnly={user?.role === "sermon-publisher"} manageUsers={Boolean(user?.manageUsers)}>
      {children}
    </AdminShell>
  );
}
