import { createHash } from "node:crypto";
import { getPublishedItems } from "../../../../../lib/cms/store";
import { readonlyPreview } from "../../../../../lib/cms/persistence";
import { mediaList } from "../../../../../lib/media";
import { renderFeed } from "../../../../../lib/podcast";
import { getSite } from "../../../../../lib/site";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (getSite() !== "kirke") return new Response(null, { status: 404 });
  const items = await getPublishedItems("kirke");
  const xml = renderFeed(
    items,
    readonlyPreview() ? [] : await mediaList("kirke"),
  );
  const tag = '"' + createHash("sha256").update(xml).digest("hex") + '"';
  const headers = {
    "Content-Type": "application/rss+xml; charset=utf-8",
    "Cache-Control": "no-cache",
    ETag: tag,
  };
  return req.headers.get("if-none-match") === tag
    ? new Response(null, { status: 304, headers })
    : new Response(xml, { headers });
}
