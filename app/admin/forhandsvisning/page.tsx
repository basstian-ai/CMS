import { Article } from "../../../components/public/article";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { getRevisions } from "../../../lib/cms/store";
import { safeId } from "../../../lib/cms/model";
import { statusLabels } from "../labels";
export default async function Preview({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; v?: string }>;
}) {
  const site = getSite();
  await requireEditor(site);
  const { id, v } = await searchParams;
  if (!safeId(id)) notFound();
  const version = (await getRevisions(site, id)).find(
    (r) => r.number === Number(v),
  );
  if (!version) notFound();
  const i = version.item;
  return (
    <>
      <Link
        className="bk-back"
        href={"/admin/innhold?id=" + encodeURIComponent(id)}
      >
        ← Til redigering
      </Link>
      <p>
        Forhåndsvisning · {statusLabels[version.stage]} · versjon {v}
      </p>
      <div className="bk-site">
        <Article data={{ site, items: [i] }} item={i} locale="nb" />
      </div>
    </>
  );
}
