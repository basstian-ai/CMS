import { getSite } from "../../../../lib/site";
import { login, requireOrigin } from "../../../../lib/cms/auth";
import { json, readObject, errorResponse } from "../../../../lib/cms/http";
import { fail } from "../../../../lib/cms/model";
import { nativeFormResponse } from "../../../../lib/native-form";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const fallback = nativeFormResponse(req);
    if (fallback) return fallback;
    const data = await readObject(req);
    if (
      typeof data.id !== "string" ||
      data.id.length > 128 ||
      typeof data.password !== "string" ||
      data.password.length > 300
    )
      return fail(401, "Kontroller innloggingen.");
    await login(
      await getSite(),
      data.id.trim(),
      data.password,
      String(data.code ?? ""),
      req.headers.get("x-vercel-forwarded-for")?.split(",")[0] ?? "local",
    );
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
