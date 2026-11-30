import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getSite } from "../../../../lib/site";
import { currentEditor, requireOrigin } from "../../../../lib/cms/auth";
import { errorResponse } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
import { indexMedia, reserveMedia, mediaTypes } from "../../../../lib/media";
export async function POST(req: Request) {
  const site = getSite(),
    token = process.env.BK_PRIVATE_BLOB_TOKEN;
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
          if (
            !new RegExp(
              "^" + site + "/[a-f0-9-]{36}\\.(mp3|png|jpe?g|webp)$",
            ).test(path)
          )
            return fail(422, "Ugyldig filnavn");
          const type = mediaTypes[path.split(".").pop()!];
          const created = await reserveMedia(site, {
            path,
            type,
            label: String(payload || "Fil").slice(0, 150),
            author: user.id,
            size: 0,
          });
          if (!created) return fail(409, "Prøv opplasting på nytt");
          return {
            maximumSizeInBytes:
              type === "audio/mpeg" ? 300_000_000 : 12_000_000,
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
          await indexMedia(site, blob.pathname);
        },
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
