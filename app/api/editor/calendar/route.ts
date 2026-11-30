import { getSite } from "../../../../lib/site";
import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { syncCalendar } from "../../../../lib/calendar";
import { errorResponse } from "../../../../lib/cms/http";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    if (
      getSite() !== "kirke" ||
      (await currentEditor("kirke"))?.role !== "publisher"
    )
      return new Response(null, { status: 403 });
  } catch (err) {
    return errorResponse(err);
  }
  let result = "ok";
  try {
    await syncCalendar();
  } catch {
    result = "feil";
  }
  return Response.redirect(
    new URL("/admin/kalender?resultat=" + result, req.url),
    303,
  );
}
