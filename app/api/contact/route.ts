import { sameOrigin } from "../../../lib/origin";
import { createHmac } from "node:crypto";
import { limit, persistentDatabaseConfigured } from "../../../lib/cms/persistence";
import { CmsError } from "../../../lib/cms/model";
import { getSite } from "../../../lib/site";
import { nativeFormResponse } from "../../../lib/native-form";
export async function POST(req: Request) {
  const json = (text: string, status: number) =>
    Response.json(
      { message: text, error: status >= 400 ? text : undefined },
      { status },
    );
  if (!sameOrigin(req)) return json("Ugyldig forespørsel", 403);
  const fallback = nativeFormResponse(req);
  if (fallback) return fallback;
  if (!req.headers.get("content-type")?.includes("application/json"))
    return json("Bruk kontaktskjemaet på nytt", 415);
  if (Number(req.headers.get("content-length")) > 16384)
    return json("Meldingen er for lang", 413);
  const text = await req.text();
  if (text.length > 16384) return json("Meldingen er for lang", 413);
  let b;
  try {
    b = JSON.parse(text);
  } catch {
    return json("Ugyldig melding", 400);
  }
  if (
    !b ||
    ["name", "email", "message"].some(
      (k) => typeof b[k] !== "string" || !b[k].trim(),
    ) ||
    b.name.length > 150 ||
    b.message.length > 5000 ||
    !/^\S+@[^\s@]+\.[^\s@]+$/.test(b.email) ||
    b.email.length > 254 ||
    /[\r\n]/.test(b.email) ||
    (b.subject != null &&
      (typeof b.subject !== "string" || b.subject.length > 200))
  )
    return json("Kontroller navn, e-post og melding", 422);
  if (b.website) return json("Meldingen er mottatt", 200);
  const site = getSite();
  const to = process.env.BK_CONTACT_TO,
    from = process.env.BK_CONTACT_FROM;
  if (
    !to ||
    !from ||
    !process.env.RESEND_API_KEY ||
    !process.env.BK_CONTACT_SALT ||
    !persistentDatabaseConfigured(site) ||
    process.env.BK_READONLY_PREVIEW === "1"
  )
    return json(
      "Skjemaet er utilgjengelig. Bruk kontaktadressen på siden.",
      503,
    );
  const ip =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0] || "local";
  const digest = createHmac("sha256", process.env.BK_CONTACT_SALT)
    .update(ip)
    .digest("hex");
  try {
    await limit(site, "contact:" + digest, 600, 4);
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: b.email,
        subject: "Kontaktskjema · " + site,
        text: [b.name, b.email, b.subject, b.message]
          .filter(Boolean)
          .join("\n\n"),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error();
    return json("Takk! Meldingen er sendt.", 200);
  } catch (error) {
    if (error instanceof CmsError && error.status === 429)
      return json("Vent litt før du prøver igjen", 429);
    return json(
      "Kunne ikke bekrefte levering. Bruk kontaktadressen på siden.",
      503,
    );
  }
}
