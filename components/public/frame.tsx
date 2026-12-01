import type { ReactNode } from "react";
import {
  CONTACT,
  localUrl,
  normalized,
  queryValue,
  safeUrl,
  siteName,
  type Locale,
  type PublicData,
  type Query,
  type Site,
} from "./content";

const churchMenu = [
  [CONTACT.kirke, "Om oss", "About"],
  ["/bidra/", "Bli med", "Get involved"],
  ["/kalender/", "Kalender", "Calendar"],
  ["/taler/", "Taler", "Sermons"],
  ["/gi-en-gave/", "Gi", "Give"],
];
const schoolMenu = [
  ["/kurstilbud/", "Kurstilbud", "Lessons"],
  ["/vare-laerere/", "Lærere", "Teachers"],
  ["/priser/", "Priser", "Fees"],
  ["/pamelding/", "Påmelding", "Enrolment"],
  ["/kontakt-oss/", "Kontakt", "Contact"],
];

export function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <span className="bk-arrow" aria-hidden="true">
      {diagonal ? "↗" : "→"}
    </span>
  );
}
export function Icon({
  type,
}: {
  type: "search" | "pin" | "calendar" | "menu" | "audio";
}) {
  const lines = {
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),
    pin: (
      <>
        <path d="M19.3 10.4c0 5.3-7.3 11-7.3 11s-7.3-5.7-7.3-11a7.3 7.3 0 1 1 14.6 0Z" />
        <circle cx="12" cy="10.4" r="2.4" />
      </>
    ),
    calendar: (
      <>
        <rect x="3.5" y="5.5" width="17" height="15" rx="2.2" />
        <path d="M7 3v5m10-5v5M4 11h16" />
      </>
    ),
    menu: (
      <>
        <path d="M3 7h18M3 12h18M3 17h18" />
      </>
    ),
    audio: (
      <>
        <path d="M4 14v-3a8 8 0 0 1 16 0v3" />
        <rect x="3" y="12" width="4" height="7" rx="2" />
        <rect x="17" y="12" width="4" height="7" rx="2" />
      </>
    ),
  };
  return (
    <svg
      className="bk-icon"
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {lines[type]}
    </svg>
  );
}
export function Logo({ site }: { site: Site }) {
  return (
    <img
      className={site === "skole" ? "bk-logo school-logo" : "bk-logo"}
      src={
        site === "skole"
          ? "/brand/kulturskolen-logo.webp"
          : "/brand/bykirken-logo.webp"
      }
      alt={siteName(site)}
      width={site === "skole" ? 500 : 510}
      height={site === "skole" ? 168 : 141}
    />
  );
}
export function Frame({
  data,
  locale,
  path,
  query,
  children,
}: {
  data: PublicData;
  locale: Locale;
  path: string;
  query: Query;
  children: ReactNode;
}) {
  const school = data.site === "skole";
  const en = locale === "en";
  const defaultMenu = school ? schoolMenu : churchMenu;
  const customMenu = data.items.find(
    (i) => i.kind === "page" && normalized(i.path) === "/hovedmeny",
  )?.links;
  const entries = customMenu
    ?.filter((l) => safeUrl(l.url))
    .map((l) => [
      l.url,
      l.label,
      defaultMenu.find(([url]) => normalized(url) === normalized(l.url))?.[2] ||
        l.label,
    ]);
  const menu = entries?.length ? entries : defaultMenu;
  const swap = new URLSearchParams();
  for (const key of ["q", "year", "speaker", "page"])
    if (queryValue(query, key)) swap.set(key, queryValue(query, key));
  if (!en) swap.set("lang", "en");
  const renderLinks = (entries: string[][]) =>
    entries.map(([url, no, eng]) => (
      <a
        key={url}
        href={localUrl(url, locale)}
        aria-current={normalized(path) === normalized(url) ? "page" : undefined}
      >
        {en ? eng : no}
      </a>
    ));
  const extra = school
    ? [["/vilkar/", "Vilkår", "Terms"]]
    : [
        ["/input/", "Barn", "Children"],
        ["/ungdom/", "Ungdom", "Youth"],
        ["/lifegrupper/", "Smågrupper", "Small groups"],
        ["/misjon-i-bykirken/", "Misjon", "Mission"],
      ];
  return (
    <div className={"bk-site" + (school ? " bk-school" : "")} lang={locale}>
      <a className="bk-skip" href="#hovedinnhold">
        {en ? "Skip to content" : "Hopp til innhold"}
      </a>
      <header className="bk-header">
        <div className="bk-shell bk-header-inner">
          <a href={localUrl("/", locale)} className="bk-home-link">
            <Logo site={data.site} />
          </a>
          <nav className="bk-nav" aria-label={en ? "Main menu" : "Hovedmeny"}>
            {renderLinks(menu.slice(0, 6))}
          </nav>
          <div className="bk-tools">
            <a
              href={localUrl("/sok/", locale)}
              className="bk-icon-link"
              aria-label={en ? "Search" : "Søk"}
            >
              <Icon type="search" />
            </a>
            <a
              className="bk-language"
              href={path + (swap.size ? "?" + swap.toString() : "")}
              hrefLang={en ? "nb" : "en"}
              aria-label={en ? "Vis på norsk" : "View in English"}
            >
              {en ? "NO" : "EN"}
            </a>
            <details className="bk-all-menu">
              <summary aria-label={en ? "All menu items" : "Hele menyen"}>
                <Icon type="menu" />
              </summary>
              <nav
                className="bk-flyout"
                aria-label={en ? "All pages" : "Alle menypunkter"}
              >
                {renderLinks([
                  ...menu,
                  ...extra,
                  ["/nyheter/", "Nyheter", "News"],
                  ["/nettstedskart/", "Nettstedskart", "Site map"],
                ])}
                <a
                  href={
                    school
                      ? "https://www.bykirken.no/"
                      : "https://www.bykirkenkulturskole.no/"
                  }
                >
                  {school ? "Bykirken" : "Kulturskolen"} <Arrow diagonal />
                </a>
              </nav>
            </details>
          </div>
        </div>
      </header>
      <main id="hovedinnhold" tabIndex={-1}>
        {children}
      </main>
      <footer className="bk-footer">
        <div className="bk-shell">
          <div className="bk-footer-top">
            <div>
              <Logo site={data.site} />
              <p>
                Træleborgveien 11
                <br />
                3112 Tønsberg
              </p>
            </div>
            <nav aria-label={en ? "Footer" : "Bunnmeny"}>
              {renderLinks([
                [CONTACT[data.site], "Kontakt", "Contact"],
                ["/nettstedskart/", "Nettstedskart", "Site map"],
                ["/personvern/", "Personvern", "Privacy"],
              ])}
              <a
                href={
                  school
                    ? "https://www.bykirken.no/"
                    : "https://www.bykirkenkulturskole.no/"
                }
              >
                {school ? "Bykirken" : "Bykirken Kulturskole"}{" "}
                <Arrow diagonal />
              </a>
            </nav>
          </div>
          <div className="bk-footer-base">
            <span>
              © {new Date().getFullYear()} {siteName(data.site)}
            </span>
            <a href="/admin">
              Redaktørinnlogging <Arrow />
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
