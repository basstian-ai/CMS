import { getSite } from "../../../../lib/site";
import {
  currentEditor,
  localGrant,
  requireOrigin,
} from "../../../../lib/cms/auth";
import { unpack, issueCode } from "../../../../lib/cms/oauth-local";
import { errorResponse } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    if (
      !req.headers
        .get("content-type")
        ?.startsWith("application/x-www-form-urlencoded") ||
      Number(req.headers.get("content-length") ?? 0) > 16384
    )
      return fail(400, "Ugyldig forespørsel.");
    const body = await req.text();
    if (body.length > 16384) return fail(400, "Ugyldig forespørsel.");
    const form = new URLSearchParams(body),
      a = unpack(form.get("request") ?? "");
    const site = getSite(),
      u = await currentEditor(site),
      g = u && (await localGrant(site, u.id, a.id));
    if (!g) return fail(403, "Manglende tillatelse.");
    const callback = new URL(a.redirect);
    if (form.get("decision") === "allow")
      callback.searchParams.set("code", await issueCode(site, g, a));
    else callback.searchParams.set("error", "access_denied");
    if (a.state) callback.searchParams.set("state", a.state);
    return Response.redirect(callback, 303);
  } catch (e) {
    return errorResponse(e);
  }
}
