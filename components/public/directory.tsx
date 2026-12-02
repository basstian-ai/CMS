import { Arrow } from "./frame";
import { AudioPlayer } from "./audio-player";
import { ArticleText } from "./article-text";
import {
  CONTACT,
  dated,
  eventWhen,
  fold,
  localUrl,
  mediaUrl,
  newest,
  normalized,
  safeUrl,
  queryValue,
  sectionName,
  upcoming,
  type Locale,
  type PublicData,
  type PublicItem,
  type Query,
} from "./content";
import { NewsList } from "./home";

export function Directory({
  data,
  path,
  locale,
  query,
}: {
  data: PublicData;
  path: string;
  locale: Locale;
  query: Query;
}) {
  const en = locale === "en";
  const search = queryValue(query, "q").trim().slice(0, 180);
  const year = queryValue(query, "year"),
    speaker = queryValue(query, "speaker");
  const isSermons = path === "/taler",
    isCalendar = path === "/kalender",
    isSearch = path === "/sok",
    isMap = path === "/nettstedskart";
  const all = isSermons
    ? newest(data.items, "sermon")
    : isCalendar
      ? upcoming(data.items)
      : path === "/nyheter"
        ? newest(data.items, "post")
        : [...data.items].sort((a, b) => a.title.localeCompare(b.title, "nb"));
  const years = Array.from(
    new Set(all.map((i) => i.date?.slice(0, 4)).filter(Boolean)),
  )
    .sort()
    .reverse();
  const speakers = Array.from(
    new Set(all.map((i) => i.speaker).filter(Boolean)),
  ).sort((a, b) => a!.localeCompare(b!, "nb"));
  const tokens = fold(search).split(/\s+/).filter(Boolean);
  const hits = all.filter((i) => {
    if (
      isSermons &&
      ((year && !i.date?.startsWith(year)) ||
        (speaker && i.speaker !== speaker))
    )
      return false;
    const haystack = fold(
      [i.title, i.summary, i.speaker, i.body].filter(Boolean).join(" "),
    );
    return tokens.every((t) => haystack.includes(t));
  });
  const pageSize = 15,
    pages = Math.max(1, Math.ceil(hits.length / pageSize)),
    selectedPage = Number(queryValue(query, "page"));
  const page = Number.isSafeInteger(selectedPage)
    ? Math.max(1, Math.min(selectedPage, pages))
    : 1;
  const visible = hits.slice((page - 1) * pageSize, page * pageSize);
  const linkTo = (n: number) => {
    const args = new URLSearchParams();
    if (search) args.set("q", search);
    if (year) args.set("year", year);
    if (speaker) args.set("speaker", speaker);
    if (n > 1) args.set("page", String(n));
    return localUrl(path + (args.size ? "?" + args.toString() : ""), locale);
  };
  const section = sectionName(path, locale);
  const names: Record<PublicItem["kind"], string> = en
    ? { page: "Page", post: "News", sermon: "Sermon", event: "Event" }
    : { page: "Side", post: "Nyhet", sermon: "Tale", event: "Samling" };
  const source = data.items.find(
    (i) => i.kind === "page" && normalized(i.path) === path,
  );
  const serviceLinks = source?.links?.filter((l) => safeUrl(l.url));
  const directories: string[] = [
    "/nyheter",
    "/sok",
    ...(data.site === "kirke" ? ["/kalender", "/taler"] : []),
    "/personvern",
  ];
  return (
    <div className="bk-shell bk-inner-page">
      <div className="bk-crumb">
        <a href={localUrl("/", locale)}>{en ? "Home" : "Forsiden"}</a>{" "}
        <span>/</span> {section}
      </div>
      <h1>{section}</h1>
      {isSermons && (
        <div className="bk-intro-row">
          <p>
            {en
              ? "Listen to sermons from Bykirken or find an earlier recording."
              : "Lytt til taler fra Bykirken, eller finn en eldre tale i arkivet."}
          </p>
          <a className="bk-more" href="/images/stories/media/bykirken.xml">
            {en ? "Subscribe via RSS" : "Abonner med RSS"} <Arrow />
          </a>
        </div>
      )}
      {(isSermons || isCalendar) && !!serviceLinks?.length && (
        <nav
          className="bk-related"
          aria-label={en ? "Related links" : "Tilknyttede lenker"}
        >
          {serviceLinks.map((l, n) => (
            <a key={n} href={localUrl(l.url, locale)}>
              {l.label} <Arrow diagonal />
            </a>
          ))}
        </nav>
      )}
      {isCalendar && data.calendarCheckedAt && (
        <p className="bk-count">
          {en
            ? "Last updated from Google Calendar"
            : "Sist oppdatert fra Google Calendar"}{" "}
          {dated(data.calendarCheckedAt, locale, {
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          })}
          .
        </p>
      )}
      {(isSearch || isSermons) && (
        <form className="bk-search-form" action={path} method="get">
          {en && <input type="hidden" name="lang" value="en" />}
          <label>
            {isSermons
              ? en
                ? "Title, speaker or Bible reference"
                : "Tittel, taler eller bibeltekst"
              : en
                ? "Search the website"
                : "Søk på nettstedet"}
            <input
              name="q"
              type="search"
              defaultValue={search}
              maxLength={180}
            />
          </label>
          {isSermons && (
            <>
              <label>
                {en ? "Year" : "År"}
                <select name="year" defaultValue={year}>
                  <option value="">{en ? "All years" : "Alle år"}</option>
                  {years.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </label>
              <label>
                {en ? "Speaker" : "Taler"}
                <select name="speaker" defaultValue={speaker}>
                  <option value="">
                    {en ? "All speakers" : "Alle talere"}
                  </option>
                  {speakers.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button className="bk-button bk-solid">
            {en ? "Search" : "Søk"} <Arrow />
          </button>
        </form>
      )}
      {isMap && (
        <div className="bk-map-links">
          {directories.map((p) => (
            <a key={p} href={localUrl(p, locale)}>
              {sectionName(p, locale)} <Arrow />
            </a>
          ))}
        </div>
      )}
      {isSearch && !search ? null : (
        <>
          {(isSearch || isSermons) && (
            <p className="bk-count" role="status">
              {hits.length}{" "}
              {isSermons
                ? en
                  ? "sermons"
                  : "taler"
                : en
                  ? "results"
                  : "treff"}
            </p>
          )}
          {!visible.length && (
            <div className="bk-empty">
              {isCalendar
                ? en
                  ? "No upcoming gatherings are listed."
                  : "Ingen kommende samlinger er oppført."
                : en
                  ? "No matching content."
                  : "Ingen treff."}{" "}
              {isCalendar && (
                <a href={localUrl(CONTACT.kirke, locale)}>
                  {en ? "Contact Bykirken" : "Kontakt Bykirken"}
                </a>
              )}
            </div>
          )}
          {path === "/nyheter" ? (
            <NewsList items={visible} locale={locale} />
          ) : (
            <div className="bk-directory">
              {visible.map((i) => (
                <article key={i.id}>
                  <div className="bk-directory-copy">
                    <div className="bk-entry-meta">
                      {(isSearch || isMap) && <span>{names[i.kind]}</span>}
                      {i.kind !== "page" && (
                        <time dateTime={i.date}>
                          {i.kind === "event"
                            ? eventWhen(i, locale)
                            : dated(i.date, locale)}
                        </time>
                      )}
                      {i.speaker && <span>{i.speaker}</span>}
                    </div>
                    <a
                      className="bk-item-title"
                      href={localUrl(i.path, locale)}
                      lang="nb"
                    >
                      {i.title} <Arrow />
                    </a>
                    {i.summary && !isMap && <p lang="nb">{i.summary}</p>}
                    {isCalendar && i.body.trim() && (
                      <div className="bk-calendar-description" lang="nb">
                        <ArticleText item={i} locale={locale} />
                      </div>
                    )}
                  </div>
                  {isSermons && mediaUrl(i.audio) && (
                    <AudioPlayer
                      compact
                      trackPlayback
                      english={en}
                      title={i.title}
                      url={mediaUrl(i.audio)!}
                    />
                  )}
                </article>
              ))}
            </div>
          )}
          {pages > 1 && (
            <nav
              className="bk-pages"
              aria-label={en ? "Pagination" : "Sidenavigasjon"}
            >
              {page > 1 && (
                <a href={linkTo(page - 1)}>{en ? "Previous" : "Forrige"}</a>
              )}
              <span>
                {page} / {pages}
              </span>
              {page < pages && (
                <a href={linkTo(page + 1)}>
                  {en ? "Next" : "Neste"} <Arrow />
                </a>
              )}
            </nav>
          )}
        </>
      )}
    </div>
  );
}
