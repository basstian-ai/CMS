import Link from "next/link";
import { notFound } from "next/navigation";
import { SitePage } from "../../../components/public/page-content";
import { normalized } from "../../../components/public/content";
import { publicDestination } from "../../../lib/cms/addresses";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { getRevisions } from "../../../lib/cms/store";
import { isOwnNewSermon, safeId } from "../../../lib/cms/model";
import { hideRetiredMedia } from "../../../lib/media";
import { getPublicContent } from "../../../lib/public-data";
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

  const [published, [draft]] = await Promise.all([
    getPublicContent(),
    hideRetiredMedia(site, [version.item]),
  ]);
  const path = publicDestination(draft.path);
  const available = {
    ...published,
    items: [
      draft,
      ...published.items.filter(
        (i) =>
          i.id !== draft.id && normalized(i.path) !== normalized(draft.path),
      ),
    ],
  };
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
              <li>{draft.kind === "sermon" ? "Sjekk tittel og dato. Prøv å spille av opptaket." : "Sjekk teksten, oppsettet og at lenkene åpner riktig side."}</li>
              <li>Bruk <strong>Til redigering</strong> for å rette eller jobbe videre med saken.</li>
            </ol>
          </PageHelp>
        </div>
      </aside>
      <SitePage available={available} path={path} query={{}} preview />
    </>
  );
}
