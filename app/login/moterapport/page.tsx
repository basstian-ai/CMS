import { redirect, notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { reportMember } from "../../../lib/cms/auth";
import { getReport } from "../../../lib/cms/report";
import ReportEditor from "./form";
import "../../admin/redaksjon.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Møterapport · Bykirken",
  robots: { index: false, follow: false },
};
export default async function PrivateReport() {
  const site = getSite();
  if (site !== "kirke") notFound();
  const member = await reportMember(site);
  if (!member) redirect("/admin/login?retur=rapport");
  const report = await getReport(site);
  return (
    <div className="bk-admin">
      <header className="bk-bar">
        <a href="/">Bykirken</a>
        <span>Intern side</span>
      </header>
      <main className="bk-editor-main">
        <div className="bk-byline">
          {member.id}
          <form action="/api/editor/logout" method="post">
            <button className="bk-quiet">Logg ut</button>
          </form>
        </div>
        <h1>Møterapport</h1>
        {report?.body ? (
          <div style={{ whiteSpace: "pre-wrap" }}>{report.body}</div>
        ) : (
          <p>Ingen rapport er lagt inn.</p>
        )}
        {member.canWrite && (
          <ReportEditor
            version={report?.version ?? 0}
            text={report?.body ?? ""}
          />
        )}
      </main>
    </div>
  );
}
