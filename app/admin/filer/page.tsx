import Link from "next/link";
import { getSite } from "../../../lib/site";
import { canApproveMedia, mediaList, privateBlobToken } from "../../../lib/media";
import { requireEditor } from "../../../lib/cms/auth";
import { getBaseContent } from "../../../lib/base-content";
import { libraryFiles } from "../../../lib/cms/media-library";
import { Gallery } from "./gallery";
import Upload from "./upload";
import { PageHelp } from "../page-help";
export default async function Files({ searchParams }: { searchParams: Promise<{ vis?: string }> }) {
  const site = getSite(),
    user = await requireEditor(site),
    media = await mediaList(site);
  const audioOnly = user.role === "sermon-publisher";
  const files = audioOnly ? media.filter(file => canApproveMedia(user, file)) : media;
  const { vis } = await searchParams;
  const view = vis === "arkiv" || vis === "opplastinger" ? vis : "bibliotek";
  const records = files.filter(m => view === "arkiv" ? !!m.retiredBy : !m.retiredBy);
  const uploadsReady = Boolean(privateBlobToken());
  return (
    <div className="bk-media-library">
      <Link href="/admin">← Redaksjonen</Link>
      <h1>Mediebibliotek</h1>
      <PageHelp key={view}>
        {view === "bibliotek" && (
          <ul>
            <li>Bruk <strong>Søk i biblioteket</strong> for å finne {audioOnly ? "et opptak" : "et bilde eller en lydfil"}. Trykk på filen for å åpne den.</li>
            <li>Du kan også velge filen under <strong>{audioOnly ? "Lyd" : "Bilde eller Lyd"}</strong> når du redigerer innhold.</li>
          </ul>
        )}
        {view === "opplastinger" && (
          <ol>
            {uploadsReady ? (
              <li>Velg {audioOnly ? "MP3-filen" : "filen"} og trykk <strong>Last opp privat</strong>.</li>
            ) : (
              <li>Kontakt driftsansvarlig hvis du trenger å få åpnet opplasting.</li>
            )}
            {user.role === "writer" ? (
              <li>Be en publiseringsansvarlig kontrollere og godkjenne filen. Deretter finner du den under <strong>Tilgjengelige filer</strong>.</li>
            ) : (
              <>
                <li>Velg <strong>Åpne fil til kontroll</strong>. Sjekk filen og at dere har rett til å dele den offentlig.</li>
                <li>Kryss av for kontrollen og velg <strong>Godkjenn offentlig fil</strong> når knappen er tilgjengelig.</li>
              </>
            )}
            {user.role === "publisher" && <li>Bruk <strong>Trekk filen tilbake</strong> på filen hvis den må fjernes.</li>}
          </ol>
        )}
        {view === "arkiv" && (
          <ul>
            <li>Finn filen i listen for å se hvem som trakk den tilbake, når og hvorfor.</li>
            {user.role === "publisher" && <li>Hvis statusen er <strong>Tilbaketrekking pågår</strong>, åpne <strong>Fullfør tilbaketrekking</strong> for å prøve igjen.</li>}
          </ul>
        )}
      </PageHelp>
      <nav className="bk-library-nav" aria-label="Mediebibliotek">
        {([["bibliotek", "Tilgjengelige filer"], ["opplastinger", "Opplastinger"], ["arkiv", "Trukket tilbake"]] as const).map(([key, title]) =>
          <Link key={key} aria-current={view === key ? "page" : undefined}
            href={key === "bibliotek" ? "/admin/filer" : "/admin/filer?vis=" + key}>{title}</Link>
        )}
      </nav>
      {view === "bibliotek" && <Gallery files={audioOnly
        ? libraryFiles(site, [], files).filter(file => file.type === "audio/mpeg")
        : libraryFiles(site, await getBaseContent(site), files)} />}
      {view === "opplastinger" && <>
      <p>
        Last opp til privat gjennomgang. {audioOnly
          ? "Du kan godkjenne dine egne MP3-filer."
          : site === "kirke"
          ? "En publiseringsansvarlig kan godkjenne egne MP3-filer. Bilder må godkjennes av en annen publiseringsansvarlig."
          : user.role === "publisher"
          ? "Du kan godkjenne bilder du selv har lastet opp. Egne lydfiler må godkjennes av en annen publiseringsansvarlig."
          : "En publiseringsansvarlig må godkjenne filen."}
      </p>
      {uploadsReady ? (
        <Upload site={site} audioOnly={audioOnly} />
      ) : (
        <p>Koble til privat Vercel Blob-lager for å åpne opplasting.</p>
      )}
      </>}
      {view === "arkiv" && !records.length && <p>Ingen filer er trukket tilbake.</p>}
      {view !== "bibliotek" && records.map((m) => (
        <section className="bk-panel" key={m.path}>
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
                Godkjent av {m.approvedBy}. Du kan velge filen direkte når du redigerer innhold.
              </p>
              <label>Offentlig filadresse
                <input readOnly value={m.url} />
              </label>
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
    </div>
  );
}
