import { timingSafeEqual } from "node:crypto";
import { syncCalendar } from "../../../../lib/calendar";
import { getSite } from "../../../../lib/site";
export async function GET(request: Request) {
  const expected = process.env.CRON_SECRET;
  const auth = Buffer.from(request.headers.get("authorization") || "");
  const correct = Buffer.from("Bearer " + expected);
  if (
    !expected ||
    auth.length !== correct.length ||
    !timingSafeEqual(auth, correct)
  )
    return new Response(null, { status: 403 });
  if (getSite() !== "kirke") return new Response(null, { status: 204 });
  if (process.env.BK_READONLY_PREVIEW === "1")
    return new Response(null, { status: 403 });
  try {
    return Response.json(await syncCalendar());
  } catch {
    return Response.json(
      { error: "Synk mislyktes. Forrige kalender er beholdt." },
      { status: 503 },
    );
  }
}
