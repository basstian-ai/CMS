import { Arrow } from "./frame";
import { localUrl, type Locale } from "./content";

export function Enrolment({ locale }: { locale: Locale }) {
  const en = locale === "en";
  let checkin: URL | undefined;
  const until = process.env.BK_CHECKIN_UNTIL;
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Oslo",
  }).format(new Date());
  if (until && /^\d{4}-\d{2}-\d{2}$/.test(until) && until >= today) {
    try {
      const url = new URL(process.env.BK_CHECKIN_URL || "");
      if (
        url.protocol === "https:" &&
        [
          "event.checkin.no",
          "www.checkin.no",
          "app.checkin.no",
          "checkin.no",
        ].includes(url.hostname) &&
        !url.username &&
        !url.password
      )
        checkin = url;
    } catch {
      /* An unconfigured registration period uses the school's contact page. */
    }
  }
  return (
    <section className="bk-shell bk-inner-page">
      <nav className="bk-crumb" aria-label={en ? "Breadcrumb" : "Brødsmuler"}>
        <a href={localUrl("/", locale)}>{en ? "Home" : "Forsiden"}</a> /{" "}
        {en ? "Enrolment" : "Påmelding"}
      </nav>
      <div className="bk-story">
        <h1>{en ? "Enrolment" : "Påmelding"}</h1>
        <p className="bk-lead">
          {checkin
            ? en
              ? "Enrol for the current term through Checkin."
              : "Søk om plass for inneværende opptak i Checkin."
            : en
              ? "Contact the school for available places and the next enrolment period."
              : "Ta kontakt med skolen for informasjon om ledige plasser og neste opptak."}
        </p>
        {checkin && (
          <a className="bk-button bk-solid" href={checkin.toString()}>
            {en ? "Continue to Checkin" : "Gå til påmelding i Checkin"}{" "}
            <Arrow diagonal />
          </a>
        )}
        <div className="bk-related">
          <a href={localUrl("/kontakt-oss/", locale)}>
            {en ? "Contact the school" : "Kontakt kulturskolen"} <Arrow />
          </a>
          <a href={localUrl("/priser/", locale)}>
            {en ? "See prices" : "Se priser"} <Arrow />
          </a>
        </div>
      </div>
    </section>
  );
}
