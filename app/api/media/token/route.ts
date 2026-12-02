import {privateBlobToken} from "../../../../lib/media";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getSite } from "../../../../lib/site";
import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { errorResponse } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
import {
  confirmUpload,
  reserveMedia,
  mediaTypes,
  validMediaPath,
} from "../../../../lib/media";
export async function POST(req: Request) {
  const site = getSite(),
    token = privateBlobToken();
  if (!token)
    return Response.json(
      { error: "Privat medielager er ikke tilkoblet." },
      { status: 503 },
    );
  try {
    const body = (await req.json()) as HandleUploadBody;
    return Response.json(
      await handleUpload({
        body,
        request: req,
        token,
        onBeforeGenerateToken: async (path, payload) => {
          requireOrigin(req);
          const user = await currentEditor(site);
          if (!user) return fail(401, "Logg inn på nytt");
          if (!validMediaPath(site, path)) return fail(422, "Ugyldig filnavn.");
          let info;
          try {
            info = JSON.parse(payload ?? "{}");
          } catch {
            return fail(422, "Ugyldige filopplysninger.");
          }
          const type = mediaTypes[path.split(".").pop()!];
          if (user.role === "sermon-publisher" && type !== "audio/mpeg")
            return fail(403, "Taleredaktører kan laste opp MP3-filer.");
          if (
            typeof info.name !== "string" ||
            !Number.isSafeInteger(info.size) ||
            info.size < 1 ||
            info.size > (type === "audio/mpeg" ? 300_000_000 : 12_000_000)
          )
            return fail(422, "Ugyldig filstørrelse.");
          const created = await reserveMedia(site, {
            path,
            type,
            label: info.name.slice(0, 150),
            author: user.id,
            size: 0,
            expectedSize: info.size,
            phase: "reserved",
          });
          if (!created) return fail(409, "Prøv opplasting på nytt");
          return {
            maximumSizeInBytes: info.size,
            allowedContentTypes: [type],
            validUntil: Date.now() + 15 * 60_000,
            allowOverwrite: false,
            addRandomSuffix: false,
            tokenPayload: path,
          };
        },
        onUploadCompleted: async ({ blob, tokenPayload }) => {
          if (blob.pathname !== tokenPayload)
            return fail(422, "Ugyldig filreferanse");
          await confirmUpload(site, blob.pathname);
        },
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
