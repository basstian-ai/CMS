import Link from "next/link";
import { getSite } from "../../../lib/site";
import { mediaList } from "../../../lib/media";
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
        Last opp til privat gjennomgang. En annen publiseringsansvarlig
        bekrefter rettighetene før en fil kan deles offentlig.
      </p>
      {process.env.BK_PRIVATE_BLOB_TOKEN ? (
        <Upload site={site} />
      ) : (
        <p>Koble til privat Vercel Blob-lager for å åpne opplasting.</p>
      )}
      {media.map((m) => (
        <section key={m.path}>
          <h2>{m.label}</h2>
          {m.url ? (
            <>
              <p>
                Godkjent av {m.approvedBy}. Bruk denne adressen i bilde- eller
                lydfeltet.
              </p>
              <input aria-label="Offentlig filadresse" readOnly value={m.url} />
            </>
          ) : (
            <>
              <p>Privat fil fra {m.author}</p>
              <a
                href={"/api/media/review?path=" + encodeURIComponent(m.path)}
                target="_blank"
                rel="noreferrer"
              >
                Åpne fil til kontroll
              </a>
              {user.role === "publisher" && user.id !== m.author && (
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
        </section>
      ))}
    </main>
  );
}
