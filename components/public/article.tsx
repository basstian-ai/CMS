import dreieskiven from "../../data/pa-dreieskiven.json";
import { ArticleText } from "./article-text";
import { Arrow } from "./frame";
import { persistentDatabaseConfigured } from "@/lib/cms/persistence";
import { analyticsEnabled } from "@/lib/site-analytics";
import { ContactForm } from "./contact-form";
import { AudioPlayer } from "./audio-player";
import { ContentPage } from "./content-page";
import {
  CONTACT,
  dated,
  eventWhen,
  localUrl,
  mediaUrl,
  normalized,
  publicImage,
  safeUrl,
  type Locale,
  type PublicData,
  type PublicItem,
} from "./content";

export function Privacy({
  data,
  locale,
}: {
  data: PublicData;
  locale: Locale;
}) {
  const en = locale === "en",
    school = data.site === "skole";
  return (
    <div className="bk-shell bk-inner-page">
      <div className="bk-crumb">
        <a href={localUrl("/", locale)}>{en ? "Home" : "Forsiden"}</a> /{" "}
        {en ? "Privacy" : "Personvern"}
      </div>
      <h1>{en ? "Privacy" : "Personvern"}</h1>
      <div className="bk-prose">
        <h2>{en ? "When you visit" : "Når du besøker nettstedet"}</h2>
        <p>
          {en
            ? "You can read pages and search without signing in. We use no Google Analytics or Google Tag Manager. The services that host the website process technical request information to deliver pages and keep the service running."
            : "Du kan lese sidene og søke uten å logge inn. Vi bruker ingen Google Analytics eller Google Tag Manager. Leverandørene som drifter nettstedet, behandler tekniske opplysninger om forespørselen for å levere sidene og holde tjenesten i drift."}
        </p>
        {analyticsEnabled() && (
          <p>
            {en
              ? "We use Vercel Web Analytics to measure visits and page views."
              : "Vi bruker Vercel Web Analytics til å måle besøk og sidevisninger."}
            {!school && (en
              ? " We also count sermons played on the website."
              : " Vi teller også taleavspillinger på nettstedet.")}
            {en
              ? " This measurement does not use cookies."
              : " Målingen bruker ikke informasjonskapsler."}
          </p>
        )}
        <h2>{en ? "Links and media" : "Lenker og medier"}</h2>
        <p>
          {en
            ? "External links open the provider’s website. When you play audio, your browser connects to the server that delivers the recording."
            : "Eksterne lenker åpner leverandørens nettsted. Når du spiller av lyd, kobler nettleseren seg til serveren som leverer opptaket."}
        </p>
        {
          <>
            <h2>{en ? "Contact and enrolment" : "Kontakt og påmelding"}</h2>
            <p>
              {en
                ? "Only include information needed to answer your enquiry. Email drafts stay in your browser until you open your email app."
                : "Ta bare med opplysningene vi trenger for å svare. E-postutkastet blir i nettleseren til du velger å åpne e-postprogrammet."}
            </p>
            {school && (
              <p>
                {en
                  ? "Registration is handled by Checkin when you follow an enrolment link."
                  : "Når du følger en påmeldingslenke, håndteres registreringen av Checkin."}
              </p>
            )}
          </>
        }
        <h2>{en ? "Questions and requests" : "Spørsmål og innsyn"}</h2>
        <p>
          {en
            ? "Contact us if you have questions about our use of your information or wish to request access, correction or deletion."
            : "Du kan kontakte oss hvis du har spørsmål om personopplysninger eller ønsker innsyn, retting eller sletting."}{" "}
          <a href={localUrl(CONTACT[data.site], locale)}>
            {en ? "Contact details" : "Kontaktopplysninger"}
          </a>
          .
        </p>
      </div>
    </div>
  );
}
export function Article({
  data,
  item,
  locale,
  contentLocale = "nb",
  preview = false,
}: {
  data: PublicData;
  item: PublicItem;
  locale: Locale;
  contentLocale?: Locale;
  preview?: boolean;
}) {
  const en = locale === "en",
    school = data.site === "skole";
  const parent =
    item.kind === "sermon"
      ? ["/taler/", en ? "Sermons" : "Taler"]
      : item.kind === "post"
        ? ["/nyheter/", en ? "News" : "Nyheter"]
        : item.kind === "event"
          ? ["/kalender/", en ? "Calendar" : "Kalender"]
          : null;
  const contact = normalized(item.path) === normalized(CONTACT[data.site]);
  const about = contact && !school;
  const directMail =
    item.links?.find((l) => l.url.startsWith("mailto:") && safeUrl(l.url))?.url ||
    (school ? "mailto:kenneth@bykirken.no" : "mailto:post@bykirken.no");
  const deliveryEnabled = !!(
    contact &&
    process.env.BK_CONTACT_TO &&
    process.env.BK_CONTACT_FROM &&
    process.env.RESEND_API_KEY &&
    process.env.BK_CONTACT_SALT &&
    process.env.BK_READONLY_PREVIEW !== "1" &&
    persistentDatabaseConfigured(data.site)
  );
  const form = contact && (
    <ContactForm english={en} fallback={directMail} deliveryEnabled={deliveryEnabled} />
  );
  const contactForm = contact && preview ? (
    <>
      <p>Kontaktskjemaet er deaktivert i forhåndsvisningen.</p>
      <div inert>{form}</div>
    </>
  ) : form;
  const links = (item.links || []).flatMap((l) => (safeUrl(l.url) ? [l] : []));
  const children = data.items.filter(
    (x) =>
      !links.some((l) => normalized(l.url) === normalized(x.path)) &&
      x.kind === "page" &&
      normalized(x.path).slice(0, normalized(x.path).lastIndexOf("/")) ===
        normalized(item.path),
  );
  const audio = mediaUrl(item.audio);
  const hasDreieskivenText = !school && item.kind === "sermon" &&
    item.id === "rss-adc2c5b63ea266d58d44317d" && audio === "/images/stories/media/261122-LTJ.mp3";
  const player = audio && (
    <div className="bk-full-player">
      <AudioPlayer title={item.title} url={audio} english={en} trackPlayback={item.kind === "sermon" && !school} />
      <a href={audio}>
        {en ? "Open audio file" : "Åpne lydfil"} <Arrow />
      </a>
    </div>
  );
  const entryMeta = (item.kind !== "page" || item.speaker) && (
    <div className="bk-entry-meta">
      {item.date && (
        <time dateTime={item.date}>
          {item.kind === "event" ? eventWhen(item, locale) : dated(item.date, locale)}
        </time>
      )}
      {item.speaker && <span>{item.speaker}</span>}
    </div>
  );
  const enrolmentNews =
    school &&
    item.kind === "post" &&
    /søkere|søk (?:nå|i ?dag)|påmelding|søknader|kulturskoleplasser/i.test(
      item.title,
    );
  const breadcrumb = (
    <nav className="bk-crumb" aria-label={en ? "Breadcrumb" : "Brødsmuler"}>
      <a href={localUrl("/", locale)}>{en ? "Home" : "Forsiden"}</a>{" "}
      {parent && (
        <>
          {" "}
          / <a href={localUrl(parent[0], locale)}>{parent[1]}</a>
        </>
      )}{" "}
      / <span aria-current="page" lang={contentLocale}>{item.title}</span>
    </nav>
  );
  if (item.kind === "page") {
    return (
      <ContentPage
        item={item}
        locale={locale}
        contentLocale={contentLocale}
        breadcrumb={breadcrumb}
        entryMeta={entryMeta}
        audio={player}
        links={links}
        subpages={children}
        aboutEmail={about ? directMail : undefined}
        contactForm={contactForm}
      />
    );
  }
  return (
    <article className="bk-shell bk-inner-page">
      {breadcrumb}
      <div className="bk-story">
        <h1 lang={contentLocale}>{item.title}</h1>
        {en && contentLocale === "nb" && (
          <p className="bk-count">This content is available in Norwegian.</p>
        )}
        {entryMeta}
        {enrolmentNews && (
          <aside className="bk-admission-note">
            {en
              ? "This dated news item describes an earlier announcement."
              : "Denne nyheten gjelder opptaket som ble omtalt på publiseringsdatoen."}{" "}
            <a href={localUrl("/pamelding/", locale)}>
              {en ? "Current enrolment information" : "Se gjeldende påmelding"}{" "}
              <Arrow />
            </a>
          </aside>
        )}
        {item.summary &&
          item.summary.toLocaleLowerCase() !==
            item.title.toLocaleLowerCase() && (
            <p className="bk-lead" lang={contentLocale}>
              {item.summary}
            </p>
          )}
        {player}
        {hasDreieskivenText && (
          <details className="bk-prose">
            <summary>{en ? "Read the sermon in Norwegian" : "Les tekstversjonen av talen"}</summary>
            <div lang="nb">
              {dreieskiven.map(({ heading, paragraphs }) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  {paragraphs.map((text) => <p key={text}>{text}</p>)}
                </section>
              ))}
            </div>
          </details>
        )}
        {publicImage(item) && (
          <img
            className="bk-article-image"
            src={publicImage(item)}
            alt=""
          />
        )}
        <div className="bk-prose" lang={contentLocale}>
          <ArticleText item={item} locale={locale} />
        </div>
        {!!links.length && (
          <nav
            className="bk-related"
            aria-label={en ? "Article links" : "Lenker i artikkelen"}
          >
            {links.map((l, n) => (
              <a key={n} href={localUrl(l.url, locale)}>
                {l.label || l.url} <Arrow diagonal={!l.url.startsWith("/")} />
              </a>
            ))}
          </nav>
        )}
        {!!children.length && (
          <div className="bk-course-links">
            {children.map((i) => (
              <a key={i.id} href={localUrl(i.path, locale)}>
                {i.title}
                <Arrow />
              </a>
            ))}
          </div>
        )}
        {contactForm}
      </div>
    </article>
  );
}
