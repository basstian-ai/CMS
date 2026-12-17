import { getSite } from "../../../lib/site";
import { currentEditor, localGrant } from "../../../lib/cms/auth";
import { editorConfig, usesSchoolEmailLogin } from "../../../lib/cms/editor-accounts";
import { unpack } from "../../../lib/cms/oauth-local";
import LoginForm from "../login/form";
import { PasswordLoginHelp } from "../login/help";
import { PageHelp } from "../page-help";
export default async function Consent({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const req = (await searchParams).request ?? "";
  let a;
  try {
    a = unpack(req);
  } catch {
    return (
      <p>
        Forespørselen er utløpt eller ugyldig. Start på nytt fra assistenten.
      </p>
    );
  }
  const site = getSite(),
    u = await currentEditor(site);
  if (!u)
    return (
      <section className="bk-login">
        <h1>Logg inn</h1>
        <p>Bekreft kontoen din før du kobler til {a.name}.</p>
        {editorConfig(site) && (
          <p><a href="/admin/login" target="_blank" rel="noopener">Logg inn med e-post i en ny fane</a>.
            Når du har bekreftet engangskoden, går du tilbake hit og{" "}
            <a href={"/admin/assistent?request=" + encodeURIComponent(req)}>fortsetter til samtykke</a>.</p>
        )}
        {!usesSchoolEmailLogin(site) && <>
          <PasswordLoginHelp />
          <LoginForm report={false} returnHere />
        </>}
      </section>
    );
  const grant = await localGrant(site, u.id, a.id);
  if (!grant)
    return (
      <p>
        Kontoeier har ikke gitt {u.name} tilgang til denne klienten på dette
        nettstedet.
      </p>
    );
  return (
    <section className="bk-login">
      <h1>Koble til {a.name}</h1>
      <PageHelp>
        <ol>
          <li>Sjekk navnet på assistenten, kontoen din og hvor mange offentlige dokumenter assistenten får tilgang til.</li>
          <li>Velg <strong>Godkjenn tilkobling</strong> hvis opplysningene stemmer, eller <strong>Avslå</strong> for å stoppe tilkoblingen.</li>
        </ol>
      </PageHelp>
      <p>
        {u.name} gir klienten tilgang til {grant.shareIds.length} forhåndsvalgte
        offentlige dokumenter. Assistenten kan sende inn endringsforslag.
      </p>
      {grant.readAnalytics && (
        <p>Klienten kan lese samlet besøksstatistikk for hele nettstedet, inkludert de mest viste sidene{site === "kirke" && " og antall taleavspillinger"}.</p>
      )}
      {grant.publishNews && (
        <p>Klienten kan også publisere nye nyheter direkte på dette nettstedet.</p>
      )}
      {grant.editNews && <p>Klienten kan rette og publisere teksten i publiserte nyheter direkte.</p>}
      {grant.publishPages && <p>Klienten kan publisere og redigere sider direkte.</p>}
      {grant.publishMenu && <p>Klienten kan oppdatere hovedmenyen og hamburgermenyen direkte.</p>}
      {grant.withdrawContent && <p>Klienten kan avpublisere sider og nyheter.</p>}
      <form method="post" action="/api/assistant/consent" className="bk-form">
        <input type="hidden" name="request" value={req} />
        <button name="decision" value="allow">
          Godkjenn tilkobling
        </button>
        <button className="bk-secondary" name="decision" value="deny">
          Avslå
        </button>
      </form>
    </section>
  );
}
