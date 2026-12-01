import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { errorResponse } from "../../../../lib/cms/http";
import { cleanText, fail } from "../../../../lib/cms/model";
import { getSite } from "../../../../lib/site";
import { retireMedia } from "../../../../lib/media";
export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const site = getSite(),
      user = await currentEditor(site);
    if (user?.role !== "publisher")
      return fail(403, "Publiseringsrettighet kreves.");
    const form = await req.formData();
    if (form.get("confirm") !== "on")
      return fail(422, "Bekreft tilbaketrekkingen.");
    const reason = cleanText(form.get("reason"), 500, "Begrunnelse", true);
    const done = await retireMedia(
      site,
      String(form.get("path")),
      user.id,
      reason,
    );
    return Response.redirect(
      new URL(
        "/admin/filer?vis=arkiv&status=" + (done ? "retired" : "retiring"),
        req.url,
      ),
      303,
    );
  } catch (e) {
    return errorResponse(e);
  }
}
