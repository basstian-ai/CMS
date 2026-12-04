import { redirect } from "next/navigation";
import { getSite } from "../../../lib/site";
import { currentEditor } from "../../../lib/cms/auth";
import { editorMfaMode } from "../../../lib/cms/supabase-editor";
import LoginForm from "./form";
import SupabaseLoginForm from "./supabase-form";
import { PageHelp } from "../page-help";
import { PasswordLoginHelp } from "./help";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ retur?: string; feil?: string }>;
}) {
  const query = await searchParams;
  const site = getSite();
  const report = site === "kirke" && query.retur === "rapport";
  if (!report && (await currentEditor(site))) redirect("/admin");
  const mode = report ? null : await editorMfaMode(site);
  return (
    <section className="bk-login">
      <h1>Logg inn</h1>
      {mode ? (
        <>
          <PageHelp>
            {mode === "email" ? (
              <ol>
                <li>Bruk e-postadressen du har fått redaktørtilgang med, og velg <strong>Send innloggingslenke</strong>.</li>
                <li>Åpne lenken i samme nettleser. Sjekk søppelpost hvis e-posten uteblir.</li>
              </ol>
            ) : (
              <ol>
                {mode === "enroll" && <li>Velg <strong>Sett opp autentiseringsapp</strong> og skann QR-koden med appen. Velg <strong>Vis oppsettsnøkkel</strong> for å legge inn nøkkelen manuelt.</li>}
                <li>Skriv inn den sekssifrede koden fra appen, og velg <strong>Bekreft og logg inn</strong>. Bruk den nye koden hvis den første har utløpt.</li>
              </ol>
            )}
          </PageHelp>
          {mode === "email" && <p>Bruk e-postadressen til redaktørkontoen din.</p>}
          {mode === "enroll" && <p>Sett opp tofaktorinnlogging første gang du logger inn.</p>}
          {query.feil === "lenke" && <p role="alert">Lenken kunne ikke bekreftes. Be om en ny lenke og åpne den i samme nettleser.</p>}
          <SupabaseLoginForm mode={mode} />
        </>
      ) : (
        <>
          <PasswordLoginHelp />
          <p>Bruk din personlige redaktørkonto.</p>
          <LoginForm report={report} />
        </>
      )}
    </section>
  );
}
