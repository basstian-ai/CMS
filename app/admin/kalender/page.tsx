import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { readCalendar } from "../../../lib/calendar";
import { PageHelp } from "../page-help";
export default async function CalendarAdmin({
  searchParams,
}: {
  searchParams: Promise<{ resultat?: string }>;
}) {
  if (getSite() !== "kirke") notFound();
  const user = await requireEditor("kirke");
  if (user.role === "sermon-publisher") notFound();
  const calendar = await readCalendar();
  const ready = Boolean(process.env.GOOGLE_CALENDAR_ICS_URL);
  const canRefresh = ready && user.role === "publisher";
  const { resultat } = await searchParams;
  return (
    <>
      <Link href="/admin">← Redaksjonen</Link>
      <h1>Kalenderimport</h1>
      <PageHelp>
        <ol>
          <li>Opprett, flytt eller avlys arrangementet i Google Calendar.</li>
          {canRefresh && <li>Velg <strong>Hent fra Google Calendar nå</strong> for å hente endringene med en gang.</li>}
          <li>Sjekk <strong>Sist lest</strong> for å se når kalenderen ble hentet. Bruk <strong>Åpne den offentlige kalenderen</strong> for å se resultatet.</li>
        </ol>
      </PageHelp>
      <p>
        Tidspunkt, flytting og avlysning redigeres i Google Calendar. Nettstedet
        viser {calendar.items.length} forekomster fra kalenderuttrekket.
      </p>
      <p>
        Sist lest{" "}
        {new Date(calendar.checkedAt).toLocaleString("nb-NO", {
          timeZone: "Europe/Oslo",
        })}{" "}
        (Oslo).
      </p>
      {resultat === "ok" && <p role="status">Importen er kontrollert.</p>}
      {resultat === "feil" && (
        <p role="alert">
          Importen mislyktes. Siste vellykkede uttrekk er beholdt.
        </p>
      )}
      {!ready && (
        <p>Be driftsansvarlig koble til Google-feeden for å hente endringer.</p>
      )}
      {canRefresh && (
        <form action="/api/editor/calendar" method="post">
          <button>Hent fra Google Calendar nå</button>
        </form>
      )}
      <Link href="/kalender">Åpne den offentlige kalenderen</Link>
    </>
  );
}
