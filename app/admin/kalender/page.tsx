import Link from "next/link";
import { notFound } from "next/navigation";
import { getSite } from "../../../lib/site";
import { requireEditor } from "../../../lib/cms/auth";
import { readCalendar } from "../../../lib/calendar";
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
  const { resultat } = await searchParams;
  return (
    <>
      <Link href="/admin">← Redaksjonen</Link>
      <h1>Kalenderimport</h1>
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
      {ready && user.role === "publisher" && (
        <form action="/api/editor/calendar" method="post">
          <button>Hent fra Google Calendar nå</button>
        </form>
      )}
      <Link href="/kalender">Åpne den offentlige kalenderen</Link>
    </>
  );
}
