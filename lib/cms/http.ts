import { NextResponse } from "next/server";
import { CmsError } from "./model";
export async function readObject(req: Request) {
  if (!req.headers.get("content-type")?.includes("application/json"))
    throw new CmsError(415, "Send JSON.");
  const stream = req.body?.getReader();
  if (!stream) throw new CmsError(400, "Forespørselen mangler innhold.");
  const parts: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const chunk = await stream.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 400000) {
      await stream.cancel();
      throw new CmsError(413, "Forslaget er for stort.");
    }
    parts.push(chunk.value);
  }
  try {
    const data = JSON.parse(Buffer.concat(parts).toString());
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {
    /* Reject malformed content independently of its media type. */
  }
  throw new CmsError(400, "Ugyldig JSON.");
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function errorResponse(error: unknown) {
  return json(
    {
      error:
        error instanceof CmsError
          ? error.message
          : "Handlingen kunne ikke fullføres. Prøv igjen.",
    },
    error instanceof CmsError ? error.status : 503,
  );
}
