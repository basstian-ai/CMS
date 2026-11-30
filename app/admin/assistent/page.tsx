import { getSite } from "../../../lib/site";
import { currentEditor, localGrant } from "../../../lib/cms/auth";
import { unpack } from "../../../lib/cms/oauth-local";
import LoginForm from "../login/form";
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
        <LoginForm report={false} returnHere />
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
      <p>
        {u.name} gir klienten tilgang til {grant.shareIds.length} forhåndsvalgte
        offentlige dokumenter. Assistenten kan sende inn endringsforslag. En
        annen person må godkjenne før publisering.
      </p>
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
