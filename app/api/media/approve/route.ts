import sharp from "sharp";
import { createHash, randomUUID } from "node:crypto";
import { get, put } from "@vercel/blob";
import { getSite } from "../../../../lib/site";
import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import {
  canApproveMedia,
  privateBlobToken,
  getMedia,
  advanceMedia,
  checkSignature,
  validMediaPath,
  confirmUpload,
  finishRetirement,
} from "../../../../lib/media";
import { fail } from "../../../../lib/cms/model";
import { errorResponse } from "../../../../lib/cms/http";
export const maxDuration = 300;
export async function POST(req: Request) {
  const site = getSite();
  try {
    requireOrigin(req);
    const user = await currentEditor(site);
    if (!user || user.role === "writer")
      return fail(403, "Publiseringsrettighet kreves");
    const form = await req.formData(),
      path = String(form.get("path"));
    if (!validMediaPath(site, path)) return fail(422, "Ugyldig filreferanse.");
    const record = await getMedia(site, path);
    if (!record || record.retiredBy || !canApproveMedia(user, record) ||
      form.get("rights") !== "on")
      return fail(403, "Filen krever godkjenning fra en publiseringsansvarlig med rett til å godkjenne den.");
    await confirmUpload(site, path);
    const file = await getMedia(site, path);
    if (
      !file ||
      file.retiredBy ||
      !canApproveMedia(user, file)
    )
      return fail(403, "Filen krever godkjenning fra en publiseringsansvarlig med rett til å godkjenne den.");
    if (
      !privateBlobToken() ||
      !process.env.BLOB_READ_WRITE_TOKEN
    )
      return fail(503, "Koble til begge medielagrene");
    if (!file.url) {
      if (file.phase === "approving" && (file.leaseUntil ?? 0) > Date.now())
        return fail(409, "Godkjenning pågår. Vent og oppdater biblioteket.");
      const active = {
        ...file,
        phase: "approving" as const,
        operation: randomUUID(),
        leaseUntil: Date.now() + 360000,
      };
      if (!(await advanceMedia(site, file, active)))
        return fail(
          409,
          "Mediefilen ble endret. Kontroller status før nytt forsøk.",
        );
      const source = await get(path, {
        token: privateBlobToken(),
        access: "private",
      });
      if (
        !source ||
        source.statusCode !== 200 ||
        source.blob.contentType !== file.type ||
        source.blob.size <= 0 ||
        source.blob.pathname !== path ||
        (file.expectedSize !== undefined &&
          source.blob.size !== file.expectedSize)
      )
        return fail(422, "Kontroller kildefilen");
      const reader = source.stream.getReader();
      const first = await reader.read();
      if (
        !first.value ||
        !checkSignature(file.type, Buffer.from(first.value))
      ) {
        await reader.cancel();
        return fail(422, "Filinnhold og type stemmer ikke");
      }
      let prefix: Uint8Array | undefined = first.value;
      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          if (prefix) {
            controller.enqueue(prefix);
            prefix = undefined;
            return;
          }
          const part = await reader.read();
          if (part.done) controller.close();
          else controller.enqueue(part.value);
        },
        cancel: (reason) => reader.cancel(reason),
      });
      const hash = createHash("sha256");
      let size = source.blob.size;
      let payload: Buffer | ReadableStream<Uint8Array>;
      if (file.type.startsWith("image/")) {
        if (size > 12_000_000) return fail(422, "Bildet er for stort");
        const raw = await new Response(stream).arrayBuffer();
        // Re-encoding removes GPS, other EXIF fields and embedded originals.
        payload = await sharp(Buffer.from(raw), {
          limitInputPixels: 40_000_000,
        })
          .rotate()
          .resize({
            width: 2400,
            height: 2400,
            fit: "inside",
            withoutEnlargement: true,
          })
          .toBuffer();
        hash.update(payload);
        size = payload.length;
      } else {
        payload = stream.pipeThrough(
          new TransformStream({
            transform(chunk, controller) {
              hash.update(chunk);
              controller.enqueue(chunk);
            },
          }),
        );
      }
      const out = await put("approved/" + path, payload, {
        access: "public",
        token: process.env.BLOB_READ_WRITE_TOKEN,
        contentType: file.type,
        allowOverwrite: true,
        cacheControlMaxAge: 60,
        multipart: true,
      });
      const approved = {
        ...active,
        phase: "approved" as const,
        operation: undefined,
        leaseUntil: undefined,
        size,
        url: out.url,
        approvedBy: user.id,
        sha256: hash.digest("hex"),
        approvedAt: new Date().toISOString(),
      };
      if (!(await advanceMedia(site, active, approved))) {
        const latest = await getMedia(site, path);
        if (latest?.phase === "retiring") await finishRetirement(site, latest);
        return fail(
          409,
          "Godkjenningen ble avbrutt. Kontroller filens status.",
        );
      }
    }
    return Response.redirect(new URL("/admin/filer?vis=opplastinger", req.url), 303);
  } catch (e) {
    return errorResponse(e);
  }
}
