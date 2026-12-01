import { getPublishedItems } from "../../../lib/cms/store";
import { getSite } from "../../../lib/site";
export async function GET(
  _: Request,
  ctx: { params: Promise<{ filename: string }> },
) {
  if (getSite() !== "kirke") return new Response(null, { status: 404 });
  const { filename } = await ctx.params;
  const i = (await getPublishedItems("kirke")).find(
    (x) => x.kind === "sermon" && x.id + ".mp3" === filename,
  );
  if (!i?.audio || !i.audio.startsWith("https://"))
    return new Response(null, { status: 404 });
  return new Response(null, {
    status: 307,
    headers: { Location: i.audio, "Cache-Control": "no-store" },
  });
}
export const HEAD = GET;
