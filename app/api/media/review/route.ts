import {privateBlobToken} from "../../../../lib/media";
import { get } from "@vercel/blob";
import { getSite } from "../../../../lib/site";
import { canApproveMedia, getMedia } from "../../../../lib/media";
import { currentEditor } from "../../../../lib/cms/auth";
export async function GET(req: Request) {
  const site = getSite(),
    user = await currentEditor(site);
  if (!user) return new Response(null, { status: 403 });
  const path = new URL(req.url).searchParams.get("path") || "";
  const m = await getMedia(site, path);
  if (!m || m.retiredBy || !privateBlobToken() ||
    (user.role === "sermon-publisher" && !canApproveMedia(user, m)))
    return new Response(null, { status: 404 });
  const obj = await get(path, {
    access: "private",
    token: privateBlobToken(),
  });
  if (!obj || obj.statusCode !== 200)
    return new Response(null, { status: 404 });
  return new Response(obj.stream, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Disposition": "attachment",
      "Content-Type": "application/octet-stream",
    },
  });
}
