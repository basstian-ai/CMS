import { getBaseContent } from "../../../../lib/base-content";
import { currentEditor } from "../../../../lib/cms/auth";
import { json, errorResponse } from "../../../../lib/cms/http";
import { editorFiles } from "../../../../lib/cms/media-library";
import { getSite } from "../../../../lib/site";

export async function GET() {
  try {
    const site = getSite();
    if (!(await currentEditor(site)))
      return json({ error: "Logg inn på nytt." }, 401);
    return json(await editorFiles(site, await getBaseContent(site)));
  } catch (error) {
    return errorResponse(error);
  }
}
