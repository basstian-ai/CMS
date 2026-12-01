import Link from "next/link";
import { getSite } from "../../../lib/site";
import { canApproveMedia, mediaList, privateBlobToken } from "../../../lib/media";
import { requireEditor } from "../../../lib/cms/auth";
import Upload from "./upload";
export default async function Files() {
  const site = getSite(),
    user = await requireEditor(site),
    media = await mediaList(site);
  return (
    <main style={{ maxWidth: 850, margin: "3rem auto", padding: 24 }}>
      <Link href="/admin">← Redaksjonen</Link>
      <h1>Mediebibliotek</h1>
      <p>
        Last opp til privat gjennomgang. {site === "kirke"
          ? "En publiseringsansvarlig kan godkjenne egne MP3-filer. Bilder må godkjennes av en annen publiseringsansvarlig."
          : "En annen publiseringsansvarlig må godkjenne filen."}
      </p>
      {privateBlobToken() ? (
        <Upload site={site} />
      ) : (
        <p>Koble til privat Vercel Blob-lager for å åpne opplasting.</p>
      )}
      {media.map((m) => (
        <section key={m.path}>
          <h2>{m.label}</h2>
          {m.retiredBy ? (
            <>
              <p>
                {m.phase === "retired"
                  ? "Trukket tilbake"
                  : "Tilbaketrekking pågår"}
                . Registrert av {m.retiredBy}{" "}
                {m.retiredAt &&
                  new Date(m.retiredAt).toLocaleString("nb-NO", {
                    timeZone: "Europe/Oslo",
                  })}
                .
              </p>
              <p>{m.retiredReason}</p>
            </>
          ) : m.url ? (
            <>
              <p>
                Godkjent av {m.approvedBy}. Bruk denne adressen i bilde- eller
                lydfeltet.
              </p>
              <input aria-label="Offentlig filadresse" readOnly value={m.url} />
            </>
          ) : (
            <>
              <p>
                {m.phase === "approving" ? "Godkjenning pågår" : "Privat fil"}{" "}
                fra {m.author}
              </p>
              <a
                href={"/api/media/review?path=" + encodeURIComponent(m.path)}
                target="_blank"
                rel="noreferrer"
              >
                Åpne fil til kontroll
              </a>
              {canApproveMedia(user, m) && (
                <form method="POST" action="/api/media/approve">
                  <input type="hidden" name="path" value={m.path} />
                  <label>
                    <input name="rights" type="checkbox" required /> Jeg har
                    kontrollert filen og retten til offentlig bruk.
                  </label>{" "}
                  <button>Godkjenn offentlig fil</button>
                </form>
              )}
            </>
          )}
          {user.role === "publisher" && m.phase !== "retired" && (
            <details>
              <summary>
                {m.phase === "retiring"
                  ? "Fullfør tilbaketrekking"
                  : "Trekk filen tilbake"}
              </summary>
              <form
                action="/api/media/retire"
                method="post"
                className="bk-form"
              >
                <input type="hidden" name="path" value={m.path} />
                <label>
                  Begrunnelse
                  <input
                    name="reason"
                    required
                    maxLength={500}
                    defaultValue={m.retiredReason ?? ""}
                  />
                </label>
                <label>
                  <input type="checkbox" name="confirm" required />
                  Jeg bekrefter at filen skal sperres og slettes fra
                  medielagrene.
                </label>
                <button>
                  {m.phase === "retiring"
                    ? "Prøv sletting igjen"
                    : "Trekk tilbake og slett filen"}
                </button>
              </form>
            </details>
          )}
        </section>
      ))}
    </main>
  );
}
