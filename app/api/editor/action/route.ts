import { getSite } from "../../../../lib/site";
import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { changeContent } from "../../../../lib/cms/store";
import { fail } from "../../../../lib/cms/model";
import { json, readObject, errorResponse } from "../../../../lib/cms/http";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const site = await getSite(),
      actor = await currentEditor(site);
    if (!actor) return fail(401, "Logg inn på nytt.");
    const data = await readObject(req);
    const number = await changeContent(site, actor, {
      id: data.id,
      action: data.action,
      expected: data.expected,
      requestId: data.requestId,
      value: data.value,
      target: data.target,
      reason: data.reason,
      scheduledAt: data.scheduledAt,
    });
    return json({ number });
  } catch (error) {
    return errorResponse(error);
  }
}
