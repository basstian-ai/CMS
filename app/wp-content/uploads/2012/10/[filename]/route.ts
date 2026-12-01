import aliases from "@/data/audio-aliases.json";
import { getSite } from "@/lib/site";
export async function GET(
  req: Request,
  ctx: { params: Promise<{ filename: string }> },
) {
  const { filename } = await ctx.params;
  const items: Record<string, { filename: string }> = aliases;
  const k = "/wp-content/uploads/2012/10/" + filename;
  if (getSite() !== "kirke" || !Object.hasOwn(items, k))
    return new Response(null, { status: 404 });
  return new Response(null, {
    status: 308,
    headers: {
      Location: new URL(
        "/images/stories/media/" + encodeURIComponent(items[k].filename),
        req.url,
      ).href,
    },
  });
}
export const HEAD = GET;
