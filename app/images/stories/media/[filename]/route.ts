import aliases from "../../../../../data/audio-aliases.json";
import { getSite } from "../../../../../lib/site";
import { getPublishedItems } from "../../../../../lib/cms/store";
import { parseByteRange } from "../../../../../lib/audio-range";
import { stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
const files: Record<
  string,
  { filename: string; length: number; type: string; sha256: string }
> = aliases;
async function serve(
  req: Request,
  ctx: { params: Promise<{ filename: string }> },
) {
  const { filename } = await ctx.params,
    pathname = "/images/stories/media/" + filename;
  const file = Object.hasOwn(files, pathname) ? files[pathname] : null;
  if (
    getSite() !== "kirke" ||
    !file ||
    path.basename(file.filename) !== file.filename
  )
    return new Response(null, { status: 404 });
  const published = (await getPublishedItems("kirke")).some(
    (i) =>
      i.kind === "sermon" &&
      i.audio &&
      decodeURI(new URL(i.audio, "https://www.bykirken.no").pathname) ===
        "/images/stories/media/" + file.filename,
  );
  if (!published) return new Response(null, { status: 404 });
  if (!process.env.VERCEL && process.env.BK_LOCAL_AUDIO_DIR) {
    const disk = path.join(process.env.BK_LOCAL_AUDIO_DIR, file.filename);
    const actual = await stat(disk).catch(() => null);
    if (!actual?.isFile() || actual.size !== file.length)
      return new Response(null, { status: 503 });
    const range = parseByteRange(req.headers.get("range"), file.length);
    if (range === false)
      return new Response(null, {
        status: 416,
        headers: { "Content-Range": "bytes */" + file.length },
      });
    const head = new Headers({
      "Accept-Ranges": "bytes",
      "Content-Type": file.type,
      "Content-Length": String(
        range ? range.end - range.start + 1 : file.length,
      ),
      ETag: '"' + file.sha256 + '"',
      "Cache-Control": "private, no-cache",
    });
    if (range)
      head.set(
        "Content-Range",
        `bytes ${range.start}-${range.end}/${file.length}`,
      );
    const body =
      req.method === "HEAD"
        ? null
        : (Readable.toWeb(
            createReadStream(disk, range || {}),
          ) as ReadableStream<Uint8Array>);
    return new Response(body, { status: range ? 206 : 200, headers: head });
  }
  const blobBase = process.env.BK_ARCHIVE_BLOB_ORIGIN;
  if (blobBase) {
    const store = new URL(blobBase);
    if (
      store.protocol !== "https:" ||
      !store.hostname.endsWith(".public.blob.vercel-storage.com")
    )
      return new Response(null, { status: 503 });
    return new Response(null, {
      status: 307,
      headers: {
        Location:
          store.origin +
          "/legacy/" +
          file.sha256 +
          "/" +
          encodeURIComponent(file.filename),
        "Cache-Control": "no-store",
      },
    });
  }
  const base =
    process.env.BK_AUDIO_BASE_URL ||
    (process.env.VERCEL_ENV === "preview"
      ? "https://www.bykirken.no/images/stories/media/"
      : "");
  if (!base)
    return new Response("Lydkilde er ikke konfigurert", { status: 503 });
  const dest = new URL(encodeURIComponent(file.filename), base.replace(/\/?$/, "/"));
  if (
    dest.protocol !== "https:" ||
    dest.username ||
    dest.password ||
    dest.origin === new URL(req.url).origin ||
    (process.env.VERCEL_ENV === "production" &&
      ["bykirken.no", "www.bykirken.no"].includes(dest.hostname))
  )
    return new Response(null, { status: 503 });
  return new Response(null, {
    status: 307,
    headers: { Location: dest.href, "Cache-Control": "no-store" },
  });
}
export const GET = serve;
export const HEAD = serve;
