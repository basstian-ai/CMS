import type { ReactNode } from "react";
import { usesSectionCards } from "../../lib/markdown";
import { defaultPeople } from "../../lib/people";
import { AboutAddress, AboutPeople } from "./about";
import { ArticleText } from "./article-text";
import { localUrl, publicImage, type Locale, type PublicItem } from "./content";

export function ContentPage({
  item,
  locale,
  contentLocale,
  breadcrumb,
  entryMeta,
  audio,
  links,
  subpages,
  aboutEmail,
  contactForm,
}: {
  item: PublicItem;
  locale: Locale;
  contentLocale: Locale;
  breadcrumb: ReactNode;
  entryMeta: ReactNode;
  audio: ReactNode;
  links: NonNullable<PublicItem["links"]>;
  subpages: PublicItem[];
  aboutEmail?: string;
  contactForm: ReactNode;
}) {
  const en = locale === "en";
  const about = Boolean(aboutEmail);
  const people = about ? item.people ?? defaultPeople : [];
  const image = publicImage(item);
  const hasBody = Boolean(item.body.trim());
  const hasLinks = links.length > 0 || subpages.length > 0;
  const summary = item.summary.toLocaleLowerCase() !== item.title.toLocaleLowerCase()
    ? item.summary
    : "";
  const cards = usesSectionCards(item);
  return (
    <article className="bk-inner-page bk-content-page">
      <header className="bk-page-hero">
        <div className="bk-shell">
          {breadcrumb}
          <div className={image ? "bk-page-hero-grid bk-page-hero-with-image" : "bk-page-hero-grid"}>
            <div className="bk-page-hero-copy">
              <h1 lang={contentLocale}>{item.title}</h1>
              {en && contentLocale === "nb" && (
                <p className="bk-page-language">This content is available in Norwegian.</p>
              )}
              {summary && <p className="bk-page-intro" lang={contentLocale}>{summary}</p>}
              {entryMeta}
            </div>
            {image && (
              <div className="bk-page-hero-image">
                <img src={image} alt="" fetchPriority="high" decoding="async" />
              </div>
            )}
          </div>
          {about && (
            <nav className="bk-page-jumps" aria-label={en ? "On this page" : "På denne siden"}>
              {hasBody && <a href="#samlinger">{en ? "Gatherings" : "Samlinger"}</a>}
              {people.length > 0 && <a href="#menneskene">{en ? "People" : "Menneskene"}</a>}
              <a href="#kontakt">{en ? "Contact" : "Kontakt"}</a>
            </nav>
          )}
        </div>
      </header>
      {(hasBody || hasLinks || audio) && (
        <div className={hasLinks && (hasBody || audio) ? "bk-shell bk-page-main bk-page-main-with-links" : "bk-shell bk-page-main"}>
          {(hasBody || audio) && (
            <div className="bk-page-reading" id={about && hasBody ? "samlinger" : undefined}>
              {about && hasBody && (
                <h2 className="bk-page-section-title">{en ? "Gatherings and community" : "Samlinger og fellesskap"}</h2>
              )}
              {audio}
              {hasBody && (
                <div className={cards ? "bk-prose bk-page-prose bk-page-prose-cards" : "bk-prose bk-page-prose"} lang={contentLocale}>
                  <ArticleText item={item} locale={locale} cards={cards} heading={about ? "h3" : "h2"} />
                </div>
              )}
            </div>
          )}
          {hasLinks && (
            <aside className="bk-page-links">
              {links.length > 0 && (
                <nav aria-labelledby="page-links-title">
                  <h2 id="page-links-title">{en ? "Find out more" : "Finn ut mer"}</h2>
                  <ul role="list">
                    {links.map((link, index) => (
                      <li key={index}><a href={localUrl(link.url, locale)}>{link.label || link.url}</a></li>
                    ))}
                  </ul>
                </nav>
              )}
              {subpages.length > 0 && (
                <nav aria-labelledby="page-subpages-title">
                  <h2 id="page-subpages-title">{en ? "Explore this section" : "Se undersidene"}</h2>
                  <ul role="list">
                    {subpages.map((page) => (
                      <li key={page.id}><a href={localUrl(page.path, locale)}>{page.title}</a></li>
                    ))}
                  </ul>
                </nav>
              )}
            </aside>
          )}
        </div>
      )}
      {people.length > 0 && <AboutPeople locale={locale} people={people} />}
      {contactForm && (
        <div className="bk-shell bk-page-contact" id={about ? "kontakt" : undefined}>
          {aboutEmail && (
            <div>
              <h2 className="bk-page-section-title">{en ? "Contact" : "Kontakt"}</h2>
              <AboutAddress email={aboutEmail} />
            </div>
          )}
          <div>{contactForm}</div>
        </div>
      )}
    </article>
  );
}
