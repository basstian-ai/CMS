import { createHash, timingSafeEqual } from "node:crypto";
import { retryRetirements } from "../../../../lib/media";
import { getSite } from "../../../../lib/site";
import { runDuePublications } from "../../../../lib/cms/schedule";
import { json, errorResponse } from "../../../../lib/cms/http";
import { readonlyPreview } from "../../../../lib/cms/persistence";
export const dynamic = "force-dynamic";
const hash = (v: string) => createHash("sha256").update(v).digest();
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    !timingSafeEqual(
      hash(req.headers.get("authorization") ?? ""),
      hash("Bearer " + secret),
    )
  )
    return json({ error: "Tilgang avvist." }, 403);
  if (readonlyPreview())
    return json({ error: "Skrivebeskyttet forhåndsvisning." }, 403);
  try {
    const result = await runDuePublications(getSite());
    const mediaRetries = await retryRetirements(getSite());
    return json({ ...result, mediaRetries }, result.requiresReview ? 503 : 200);
  } catch (e) {
    return errorResponse(e);
  }
}
