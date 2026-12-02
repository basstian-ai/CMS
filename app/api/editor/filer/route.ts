import { getBaseContent } from "../../../../lib/base-content";
import { currentEditor } from "../../../../lib/cms/auth";
import { json, errorResponse } from "../../../../lib/cms/http";
import { editorFiles } from "../../../../lib/cms/media-library";
import { getSite } from "../../../../lib/site";

export async function GET() {
  try {
    const site = getSite();
    const user = await currentEditor(site);
    if (!user) return json({ error: "Logg inn på nytt." }, 401);
    const audioAuthor = user.role === "sermon-publisher" ? user.id : undefined;
    return json(await editorFiles(site, audioAuthor ? [] : await getBaseContent(site), audioAuthor));
  } catch (error) {
    return errorResponse(error);
  }
}
