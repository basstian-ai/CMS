import { redirect } from "next/navigation";
import { getSite } from "../../../lib/site";
import { currentEditor } from "../../../lib/cms/auth";
import { editorMfaMode } from "../../../lib/cms/supabase-editor";
import LoginForm from "./form";
import SupabaseLoginForm from "./supabase-form";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ retur?: string; feil?: string }>;
}) {
  const query = await searchParams;
  const report = query.retur === "rapport";
  const site = getSite();
  if (!report && (await currentEditor(site))) redirect("/admin");
  const mode = report ? null : await editorMfaMode(site);
  return (
    <section className="bk-login">
      <h1>Logg inn</h1>
      {mode ? (
        <>
          {mode === "email" && <p>Bruk e-postadressen til redaktørkontoen din.</p>}
          {mode === "enroll" && <p>Sett opp tofaktorinnlogging første gang du logger inn.</p>}
          {query.feil === "lenke" && <p role="alert">Lenken kunne ikke bekreftes. Be om en ny lenke og åpne den i samme nettleser.</p>}
          <SupabaseLoginForm mode={mode} />
        </>
      ) : (
        <>
          <p>Bruk din personlige redaktørkonto.</p>
          <LoginForm report={report} />
        </>
      )}
    </section>
  );
}
