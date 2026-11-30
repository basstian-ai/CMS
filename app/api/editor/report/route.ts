import { getSite } from "../../../../lib/site";
import { reportMember, requireOrigin } from "../../../../lib/cms/auth";
import { fail } from "../../../../lib/cms/model";
import { json, readObject, errorResponse } from "../../../../lib/cms/http";
import { writeReport } from "../../../../lib/cms/report";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const site = getSite(),
      u = await reportMember(site);
    if (site !== "kirke" || !u?.canWrite)
      return fail(403, "Tilgang til rapportredigering kreves.");
    const value = await readObject(req);
    await writeReport(site, u.id, value.version, value.body);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
