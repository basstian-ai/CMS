import Link from "next/link";
import { getSite } from "../../lib/site";
import { getAnalyticsPeriod } from "../../lib/cms/analytics";
import { requireEditor } from "../../lib/cms/auth";
import { auditTrail, getHeads, getPublishedItems } from "../../lib/cms/store";
import { isOwnNewSermon } from "../../lib/cms/model";
import { statusLabels, kindLabels, shownTime } from "./labels";
import { PageHelp } from "./page-help";
import { AnalyticsPanel } from "./analytics-panel";

const pageSize = 30;
const libraryId = "innholdsbibliotek";
const libraryUrl = "/admin#" + libraryId;
const day = new Intl.DateTimeFormat("nb-NO", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Oslo",
});

function listUrl(filters: Record<string, string>, period?: string) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  if (period) params.set("statistikk", period);
  return params.size ? "/admin?" + params + "#" + libraryId : libraryUrl;
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const site = getSite();
  const user = await requireEditor(site);
  const params = await searchParams;
  const sermonOnly = user.role === "sermon-publisher";
  const [heads, published, audit] = await Promise.all([
    getHeads(site),
    sermonOnly ? [] : getPublishedItems(site),
    sermonOnly ? [] : auditTrail(site),
  ]);
  const rows = new Map(
    published.filter(i => i.kind !== "event")
      .map(item => [item.id, { item, stage: "published", date: item.date ?? "" }]),
  );
  for (const head of heads) {
    if (sermonOnly ? isOwnNewSermon(head, user.id) : head.stage !== "discarded")
      rows.set(head.item.id, head);
  }

  const q = String(params.q ?? "").trim();
  const term = q.toLocaleLowerCase("nb");
  const kind = String(params.type ?? "");
  const status = String(params.status ?? "");
  const analyticsPeriod = sermonOnly ? undefined : getAnalyticsPeriod(params.statistikk);
  const filtered = Array.from(rows.values()).filter(({ item }) =>
    (!kind || item.kind === kind) &&
    (!term || (item.title + " " + item.path).toLocaleLowerCase("nb").includes(term)),
  );
  const statusCount = (stage: string) => filtered.filter(row => row.stage === stage).length;
  const matches = filtered.filter(row => !status || row.stage === status)
    .sort((a, b) => b.date.localeCompare(a.date) || a.item.title.localeCompare(b.item.title, "nb"));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.page)) || 1));
  const contentFilters = { q, type: kind, status, page: page > 1 ? String(page) : "" };
  const contentUrl = (status: string, page = 1) =>
    listUrl({ ...contentFilters, status, page: page > 1 ? String(page) : "" }, analyticsPeriod?.selection);
  const first = (page - 1) * pageSize;
  const statusFilters = [
    { stage: "", text: "Alt innhold", count: filtered.length },
    { stage: "draft", text: "Kladder", count: statusCount("draft") },
    { stage: "review", text: "Til godkjenning", count: statusCount("review") },
    ...["scheduled", "withdrawn", "published"].filter(stage => stage === status || statusCount(stage) > 0).map(stage => ({ stage, text: statusLabels[stage], count: statusCount(stage) })),
  ];
  const peoplePage = Array.from(rows.values()).find(({ item }) =>
    item.kind === "page" && item.path.replace(/\/+$/, "") === "/om-oss",
  );
  const titleById = new Map(heads.map(({ item }) => [item.id, item.title]));
  return (
    <>
      <div className="bk-account">
        <span>{user.name} <span aria-hidden="true">·</span> {sermonOnly ? "Taleredaktør" : user.role === "publisher" ? "Publiseringsansvarlig" : "Skribent"}</span>
        <form action="/api/editor/logout" method="post"><button className="bk-quiet">Logg ut</button></form>
      </div>
      <div className="bk-heading">
        <h1>Redaksjonsoversikt</h1>
        <nav aria-label="Opprett innhold" className="bk-create-actions">
          {!sermonOnly && <>
            <Link className="bk-button" href="/admin/innhold?type=post">Ny nyhet</Link>
            <Link className="bk-button bk-secondary" href="/admin/innhold?type=page">Ny side</Link>
          </>}
          {site === "kirke" && <Link className="bk-button bk-secondary" href="/admin/innhold?type=sermon">Ny tale</Link>}
        </nav>
      </div>
      <PageHelp>
        <ul>
          {sermonOnly ? (
            <>
              <li>Velg <strong>Ny tale</strong> for å legge inn et opptak.</li>
              <li>Bruk <strong>Søk i innholdet</strong> eller <strong>Kladder</strong> for å finne en tale du jobber med.</li>
              <li>Åpne <strong>Til godkjenning</strong> for å finne talene du kan publisere.</li>
            </>
          ) : (
            <>
              <li>Bruk <strong>Søk i innholdet</strong>, <strong>Innholdstype</strong> eller statusfiltrene for å finne en sak.</li>
              <li>Opprett innhold med <strong>Ny nyhet</strong>, <strong>Ny side</strong>{site === "kirke" && <> eller <strong>Ny tale</strong></>}.</li>
              <li>Åpne <strong>Til godkjenning</strong> for å {user.role === "publisher" ? "finne saker som venter på gjennomgang" : "se saker som er sendt inn"}.</li>
            </>
          )}
        </ul>
      </PageHelp>
      {analyticsPeriod && (
        <>
          <nav aria-label="Rediger nettstedet" className="bk-shortcuts">
            <span>Rediger</span>
            <Link href="/admin/innhold?del=forside">Forside</Link>
            <Link href="/admin/innhold?del=hovedmeny">Hovedmeny</Link>
            {site === "kirke" && peoplePage && (
              <Link href={"/admin/innhold?id=" + encodeURIComponent(peoplePage.item.id) + "#personer"}>Personer</Link>
            )}
          </nav>
          <AnalyticsPanel site={site} published={published} period={analyticsPeriod} contentFilters={contentFilters} />
        </>
      )}
      {params.forkastet === "1" && <p role="status">Kladden er forkastet.</p>}
      <section id={libraryId} className="bk-library" aria-labelledby="bk-library-title">
        <h2 id="bk-library-title">Innholdsbibliotek</h2>
        <form action={libraryUrl} className="bk-search" role="search" key={q + "/" + kind}>
          <label htmlFor="search-content">Søk i innholdet
            <input type="search" id="search-content" name="q" defaultValue={q} placeholder="Tittel eller nettadresse" />
          </label>
          {!sermonOnly && <label>Innholdstype
            <select name="type" defaultValue={kind}>
              <option value="">Alle typer</option>
              <option value="page">Sider</option>
              <option value="post">Nyheter</option>
              {(site === "kirke" || kind === "sermon" || published.some(i => i.kind === "sermon") ||
                heads.some(h => h.item.kind === "sermon")) && <option value="sermon">Taler</option>}
            </select>
          </label>}
          <input type="hidden" name="status" value={status} />
          {analyticsPeriod?.selection && <input type="hidden" name="statistikk" value={analyticsPeriod.selection} />}
          <button>Søk</button>
        </form>
        <nav className="bk-status-filters" aria-label="Publiseringsstatus">
          {statusFilters.map(({ stage, text, count }) => (
            <Link key={stage} href={contentUrl(stage)} scroll={false} aria-current={stage === status ? "page" : undefined}>
              {text} <strong>{count}</strong>
            </Link>
          ))}
        </nav>
        <div className="bk-results">
          <p role="status">
            {matches.length > pageSize
              ? "Viser " + (first + 1) + "–" + Math.min(first + pageSize, matches.length) + " av " + matches.length
              : matches.length === 0 ? "Ingen treff" : matches.length + " treff"}
          </p>
          {(q || status || kind) && <Link href={listUrl({}, analyticsPeriod?.selection)} scroll={false}>Nullstill filtre</Link>}
        </div>
        <ul className="bk-docs">
          {matches.slice(first, first + pageSize).map(({ item, stage, date }) => (
            <li key={item.id}>
              <Link className="bk-row" href={"/admin/innhold?id=" + encodeURIComponent(item.id)}>
                <span className="bk-doc-info">
                  <strong>{item.title}</strong>
                  <small>{kindLabels[item.kind]} <span aria-hidden="true">·</span> {item.path}</small>
                </span>
                {date && Number.isFinite(Date.parse(date)) && <time dateTime={date}>{day.format(new Date(date))}</time>}
                <span className={"bk-status " + stage}>{statusLabels[stage]}</span>
                <span className="bk-row-arrow" aria-hidden="true">›</span>
              </Link>
            </li>
          ))}
        </ul>
        {!matches.length && <p className="bk-empty-list">
          {q || kind ? "Prøv et annet søkeord eller nullstill filtrene." :
            status === "review" ? "Når en sak sendes til godkjenning, finner du den her." :
            status === "draft" ? "Nye kladder dukker opp her når de er lagret." : "Opprett innhold for å komme i gang."}
        </p>}
        {pages > 1 && <nav aria-label="Sider i innholdsoversikten" className="bk-pagination">
          {page > 1 && <Link rel="prev" href={contentUrl(status, page - 1)}>← Forrige</Link>}
          <span>Side {page} av {pages}</span>
          {page < pages && <Link rel="next" href={contentUrl(status, page + 1)}>Neste →</Link>}
        </nav>}
      </section>
      {!sermonOnly && <details className="bk-panel">
        <summary>Siste redaksjonelle handlinger</summary>
        {audit.length > 0 ? <ul>
          {audit.slice(0, 30).map(a => (
            <li key={a.id + "/" + a.version}>
              {actionLabel[a.action]} ·{" "}
              <Link href={"/admin/innhold?id=" + encodeURIComponent(a.id)}>
                {titleById.get(a.id) ?? rows.get(a.id)?.item.title ?? a.id}
              </Link>{" "}
              <small>· {shownTime(a.date)} · {a.actor} · v{a.version}</small>
            </li>
          ))}
        </ul> : <p>Ingen registrerte endringer ennå.</p>}
      </details>}
    </>
  );
}

const actionLabel = {
  schedule: "Godkjent og planlagt", save: "Lagret", discard: "Forkastet kladd",
  submit: "Sendt til godkjenning", return: "Returnert", restore: "Hentet versjon",
  withdraw: "Avpublisert", publish: "Godkjent og publisert",
};
