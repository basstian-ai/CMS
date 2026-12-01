import { requireOrigin, issueSupabaseEditorSession } from "../../../../lib/cms/auth";
import { json, readObject, errorResponse } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
import { sendEditorLink, enrollEditorFactor, verifyEditorFactor } from "../../../../lib/cms/supabase-editor";
import { getSite } from "../../../../lib/site";
import { nativeFormResponse } from "../../../../lib/native-form";

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const fallback = nativeFormResponse(request);
    if (fallback) return fallback;
    const body = await readObject(request);
    const site = getSite();
    if (body.action === "email") {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail(422, "Skriv inn en gyldig e-postadresse.");
      await sendEditorLink(site, request.url, email, request.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "local");
      return json({ ok: true });
    }
    if (body.action === "enroll") return json(await enrollEditorFactor(site, request.url));
    if (body.action === "verify") {
      if (typeof body.code !== "string" || !/^\d{6}$/.test(body.code))
        return fail(422, "Skriv inn de seks sifrene fra autentiseringsappen.");
      const person = await verifyEditorFactor(site, request.url, body.code);
      await issueSupabaseEditorSession(person);
      return json({ ok: true });
    }
    return fail(422, "Ugyldig innloggingsforespørsel.");
  } catch (error) {
    return errorResponse(error);
  }
}
