import { DraftPage } from "./draft-page";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { getRevisions } from "../../../lib/cms/store";
import { isOwnNewSermon, safeId } from "../../../lib/cms/model";
import { statusLabels } from "../labels";
import { PageHelp } from "../page-help";
import "./preview.css";

export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; v?: string }>;
}) {
  const site = getSite();
  const user = await requireEditor(site);
  const { id, v } = await searchParams;
  if (!safeId(id)) notFound();
  const version = (await getRevisions(site, id)).find(
    (r) => r.number === Number(v),
  );
  if (!version || (user.role === "sermon-publisher" && !isOwnNewSermon(version, user.id))) notFound();

  return (
    <>
      <aside className="bk-revision-bar" aria-label="Forhåndsvisning">
        <div className="bk-shell">
          <div>
            <strong>Forhåndsvisning</strong>
            <span>
              {statusLabels[version.stage]} · Versjon {version.number}
            </span>
          </div>
          <Link href={"/admin/innhold?id=" + encodeURIComponent(id)}>
            ← Til redigering
          </Link>
          <PageHelp>
            <ol>
              <li>{version.item.kind === "sermon" ? "Sjekk tittel og dato. Prøv å spille av opptaket." : "Sjekk teksten, oppsettet og at lenkene åpner riktig side."}</li>
              <li>Bruk <strong>Til redigering</strong> for å rette eller jobbe videre med saken.</li>
            </ol>
          </PageHelp>
        </div>
      </aside>
      <DraftPage item={version.item} />
    </>
  );
}
