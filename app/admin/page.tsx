import Link from "next/link";
import { getSite } from "../../lib/site";
import { requireEditor } from "../../lib/cms/auth";
import { auditTrail, getHeads, getPublishedItems } from "../../lib/cms/store";
import { statusLabels, kindLabels, shownTime } from "./labels";
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const site = getSite(),
    u = await requireEditor(site),
    params = await searchParams;
  const [heads, pub, audit] = await Promise.all([
    getHeads(site),
    getPublishedItems(site),
    auditTrail(site),
  ]);
  const rows = new Map(
    pub
      .filter((x) => x.kind !== "event")
      .map((i) => [i.id, { item: i, stage: "published", date: i.date ?? "" }]),
  );
  for (const h of heads) {
    if (h.stage !== "discarded") rows.set(h.item.id, h);
  }
  const q = String(params.q ?? "")
      .trim()
      .toLocaleLowerCase("nb"),
    status = String(params.status ?? "");
  const matches = Array.from(rows.values())
    .filter(
      (r) =>
        (!q ||
          (r.item.title + " " + r.item.path)
            .toLocaleLowerCase("nb")
            .includes(q)) &&
        (!status || r.stage === status),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.item.title.localeCompare(b.item.title, "nb"),
    );
  const page = Math.min(
    Math.ceil(matches.length / 30) || 1,
    Math.max(1, Number(params.page) || 1),
  );
  const pageLink = (n: number) =>
    "/admin?" + new URLSearchParams({ q, status, page: String(n) });
  return (
    <>
      <div className="bk-byline">
        <span>
          {u.name} ·{" "}
          {u.role === "publisher" ? "Publiseringsansvarlig" : "Skribent"}
        </span>
        <form action="/api/editor/logout" method="post">
          <button className="bk-quiet">Logg ut</button>
        </form>
      </div>
      <div className="bk-heading">
        <h1>Innhold</h1>
        <div className="bk-controls">
          {site === "kirke" && (
            <Link href="/admin/kalender">Kalenderimport</Link>
          )}
          <Link href="/admin/filer">Mediebibliotek</Link>
          <Link className="bk-button" href="/admin/innhold">
            Opprett innhold
          </Link>
        </div>
      </div>
      <nav className="bk-tabs">
        <Link aria-current={!status ? "page" : undefined} href="/admin">
          Alt innhold
        </Link>
        <Link
          aria-current={status === "draft" ? "page" : undefined}
          href="/admin?status=draft"
        >
          Kladder
        </Link>
        <Link
          aria-current={status === "review" ? "page" : undefined}
          href="/admin?status=review"
        >
          Til godkjenning ({heads.filter((x) => x.stage === "review").length})
        </Link>
      </nav>
      {params.forkastet === "1" && <p role="status">Kladden er forkastet.</p>}
      <form className="bk-search">
        <label className="bk-sr" htmlFor="search-content">
          Søk i innholdet
        </label>
        <input
          type="search"
          id="search-content"
          name="q"
          defaultValue={q}
          placeholder="Søk etter tittel eller nettadresse"
        />
        <input type="hidden" name="status" value={status} />
        <button>Søk</button>
      </form>
      <ul className="bk-docs">
        {matches.slice((page - 1) * 30, page * 30).map((r) => (
          <li key={r.item.id}>
            <Link href={"/admin/innhold?id=" + encodeURIComponent(r.item.id)}>
              <span>{r.item.title}</span>
              <small>
                {kindLabels[r.item.kind]} · {r.item.path}
              </small>
            </Link>
            <span className={"bk-status " + r.stage}>
              {statusLabels[r.stage]}
            </span>
          </li>
        ))}
      </ul>
      {!matches.length && <p>Ingen treff.</p>}
      <nav className="bk-controls">
        {page > 1 && <Link href={pageLink(page - 1)}>← Forrige</Link>}
        {page * 30 < matches.length && (
          <Link href={pageLink(page + 1)}>Neste →</Link>
        )}
      </nav>
      <details className="bk-panel">
        <summary>Siste redaksjonelle handlinger</summary>
        <ul>
          {audit.slice(0, 30).map((a) => (
            <li key={a.id + a.version}>
              {shownTime(a.date)} · {a.actor} · {actionLabel[a.action]} ·{" "}
              <Link href={"/admin/innhold?id=" + encodeURIComponent(a.id)}>
                {rows.get(a.id)?.item.title ?? a.id}
              </Link>{" "}
              (v{a.version})
            </li>
          ))}
        </ul>
        {!audit.length && <p>Ingen registrerte endringer ennå.</p>}
      </details>
    </>
  );
}
const actionLabel = {
  schedule: "Godkjent og planlagt",
  save: "Lagret",
  discard: "Forkastet kladd",
  submit: "Sendt til godkjenning",
  return: "Returnert",
  restore: "Hentet versjon",
  withdraw: "Avpublisert",
  publish: "Godkjent og publisert",
};
