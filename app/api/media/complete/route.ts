import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { json, errorResponse, readObject } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
import { getSite } from "../../../../lib/site";
import { confirmUpload } from "../../../../lib/media";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const site = getSite(),
      user = await currentEditor(site);
    if (!user) return fail(401, "Logg inn igjen.");
    const input = await readObject(req);
    await confirmUpload(site, String(input.path), user.id);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
