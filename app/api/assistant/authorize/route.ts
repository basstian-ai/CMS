import { authorization, builtin } from "../../../../lib/cms/oauth-local";
import { errorResponse } from "../../../../lib/cms/http";
export function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    authorization(params);
    const target = new URL("/admin/assistent", builtin()!.issuer);
    target.searchParams.set(
      "request",
      Buffer.from(params.toString()).toString("base64url"),
    );
    return Response.redirect(target, 303);
  } catch (e) {
    return errorResponse(e);
  }
}
