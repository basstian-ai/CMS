import { Arrow, Icon } from "./frame";
import { AudioPlayer } from "./audio-player";
import {
  CONTACT,
  dated,
  eventWhen,
  localUrl,
  mediaUrl,
  newest,
  normalized,
  publicImage,
  upcoming,
  type Locale,
  type PublicData,
  type PublicItem,
} from "./content";

function More({
  path,
  children,
  locale,
}: {
  path: string;
  children: React.ReactNode;
  locale: Locale;
}) {
  return (
    <a className="bk-more" href={localUrl(path, locale)}>
      {children} <Arrow />
    </a>
  );
}

export function NewsList({
  items,
  locale,
}: {
  items: PublicItem[];
  locale: Locale;
}) {
  return (
    <div className="bk-news-list">
      {items.map((item) => (
        <article key={item.id}>
          <a className="bk-news-link" href={localUrl(item.path, locale)}>
            {publicImage(item) && (
              <img src={publicImage(item)} alt="" loading="lazy" />
            )}
            <div>
              <time>{dated(item.date, locale)}</time>
              <h3 lang="nb">{item.title}</h3>
              {item.summary && <p lang="nb">{item.summary}</p>}
            </div>
            <Arrow />
          </a>
        </article>
      ))}
    </div>
  );
}

function Sermons({ items, locale }: { items: PublicItem[]; locale: Locale }) {
  const en = locale === "en";
  return (
    <div className="bk-episodes">
      {items.map((item) => {
        const url = mediaUrl(item.audio);
        return (
          <article key={item.id} className="bk-episode">
            {url && (
              <AudioPlayer compact english={en} url={url} title={item.title} />
            )}
            <div>
              <a
                className="bk-item-title"
                href={localUrl(item.path, locale)}
                lang="nb"
              >
                {item.title}
              </a>
              <p>
                {[
                  item.speaker,
                  dated(item.date, locale, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
export function Home({ data, locale }: { data: PublicData; locale: Locale }) {
  const en = locale === "en",
    school = data.site === "skole";
  const news = newest(data.items, "post").slice(0, 4),
    talks = newest(data.items, "sermon").slice(0, 3),
    events = upcoming(data.items).slice(0, 3);
  const landing = data.items.find(
    (i) => i.kind === "page" && ["/", "/forside"].includes(normalized(i.path)),
  );
  return (
    <>
      <section className="bk-hero">
        <div className="bk-shell bk-hero-grid">
          <div className="bk-hero-copy">
            <p className="bk-location">
              <span className="bk-location-rule" />
              {school
                ? en
                  ? "Music school in Tønsberg"
                  : "Kulturskole i Tønsberg"
                : en
                  ? "Church in Tønsberg"
                  : "Kirke i Tønsberg"}
            </p>
            <h1>
              {landing?.title ||
                (school
                  ? en
                    ? "Make music together."
                    : "Musikkglede sammen."
                  : en
                    ? "Welcome, whoever you are."
                    : "Velkommen uansett.")}
            </h1>
            <p className="bk-hero-intro">
              {landing?.summary ||
                (school
                  ? en
                    ? "Explore music through individual lessons, group lessons and playing together."
                    : "Utforsk musikken gjennom individuell undervisning, grupper og samspill."
                  : en
                    ? "Join us for worship, teaching and coffee in the café. Children have their own activities during the Sunday service."
                    : "Hos oss er det plass til deg. Bli med på gudstjeneste, la barna utforske sitt eget tilbud, og møt oss over en kaffe etterpå.")}
            </p>
            <div className="bk-hero-actions">
              <a
                className="bk-button bk-accent"
                href={localUrl(school ? "/kurstilbud/" : "/kalender/", locale)}
              >
                {school
                  ? en
                    ? "Explore lessons"
                    : "Se kurstilbud"
                  : en
                    ? "See the calendar"
                    : "Se kalenderen"}{" "}
                <Arrow />
              </a>
              <a
                className="bk-button bk-quiet"
                href={localUrl(school ? "/pamelding/" : CONTACT.kirke, locale)}
              >
                {school
                  ? en
                    ? "Enrolment"
                    : "Påmelding"
                  : en
                    ? "Visit us"
                    : "Besøk oss"}{" "}
                <Arrow />
              </a>
            </div>
          </div>
          <div className="bk-hero-photo">
            <img
              src={
                (landing && publicImage(landing)) ||
                (school ? "/brand/kulturskolen.webp" : "/brand/bykirken.webp")
              }
              alt={
                landing && publicImage(landing)
                  ? ""
                  : school
                    ? en
                      ? "Drums and guitars at the music school"
                      : "Trommer og gitar på kulturskolen"
                    : en
                      ? "The Bykirken sign on our building in Tønsberg"
                      : "Bykirkens skilt på fasaden i Tønsberg"
              }
              fetchPriority="high"
            />
          </div>
        </div>
      </section>
      <div className="bk-info-strip">
        <div className="bk-shell">
          <span>
            <Icon type="pin" />
            Træleborgveien 11, Tønsberg
          </span>
          <a href={localUrl(school ? "/priser/" : CONTACT.kirke, locale)}>
            {school
              ? en
                ? "Fees and terms"
                : "Priser og vilkår"
              : en
                ? "Directions and contact"
                : "Veibeskrivelse og kontakt"}{" "}
            <Arrow />
          </a>
        </div>
      </div>
      <div className="bk-shell bk-home-body">
        {!school && (
          <div className="bk-home-pair">
            <section className="bk-home-section">
              <div className="bk-section-head">
                <h2>{en ? "Coming up" : "Det skjer"}</h2>
                <More path="/kalender/" locale={locale}>
                  {en ? "Full calendar" : "Hele kalenderen"}
                </More>
              </div>
              {events.length ? (
                <div className="bk-events">
                  {events.map((item) => (
                    <a
                      key={item.id}
                      href={localUrl(item.path, locale)}
                      className="bk-event"
                    >
                      <span className="bk-date-tile">
                        <b>{dated(item.date, locale, { day: "numeric" })}</b>
                        <span>
                          {dated(item.date, locale, { month: "short" })}
                        </span>
                      </span>
                      <div>
                        <span className="bk-item-title" lang="nb">
                          {item.title}
                        </span>
                        <p>{eventWhen(item, locale)}</p>
                      </div>
                      <Arrow />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="bk-empty">
                  {en
                    ? "No upcoming events are listed. Please contact us for the next gathering."
                    : "Ingen kommende samlinger er oppført. Ta gjerne kontakt for tidspunktet for neste samling."}{" "}
                  <a href={localUrl(CONTACT.kirke, locale)}>
                    {en ? "Contact" : "Kontakt"}
                  </a>
                </p>
              )}
            </section>
            <section className="bk-home-section">
              <div className="bk-section-head">
                <h2>{en ? "Latest sermons" : "Siste taler"}</h2>
                <More path="/taler/" locale={locale}>
                  {en ? "All sermons" : "Alle taler"}
                </More>
              </div>
              {talks.length ? (
                <Sermons items={talks} locale={locale} />
              ) : (
                <p className="bk-empty">
                  {en
                    ? "There are no published sermons."
                    : "Ingen taler er publisert."}
                </p>
              )}
            </section>
          </div>
        )}
        {school && (
          <section className="bk-school-top">
            <div className="bk-section-head">
              <h2>{en ? "Study music" : "Lær musikk"}</h2>
              <More path="/kurstilbud/" locale={locale}>
                {en ? "All lessons" : "Alle kurstilbud"}
              </More>
            </div>
            <div className="bk-course-links">
              {data.items
                .filter(
                  (x) =>
                    x.kind === "page" &&
                    normalized(x.path).startsWith("/kurstilbud/"),
                )
                .slice(0, 4)
                .map((i) => (
                  <a key={i.id} href={localUrl(i.path, locale)}>
                    {i.title}
                    <Arrow />
                  </a>
                ))}
            </div>
          </section>
        )}
        <section className="bk-home-section bk-news-section">
          <div className="bk-section-head">
            <h2>{en ? "Latest news" : "Siste nytt"}</h2>
            <More path="/nyheter/" locale={locale}>
              {en ? "All news" : "Alle nyheter"}
            </More>
          </div>
          {news.length ? (
            <NewsList items={news} locale={locale} />
          ) : (
            <p className="bk-empty">
              {en
                ? "No news has been published."
                : "Ingen nyheter er publisert."}
            </p>
          )}
        </section>
      </div>
    </>
  );
}
