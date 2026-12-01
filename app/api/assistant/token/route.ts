import { getSite } from "../../../../lib/site";
import { localGrant } from "../../../../lib/cms/auth";
import { exchange } from "../../../../lib/cms/oauth-local";
import { json } from "../../../../lib/cms/http";
import { CmsError } from "../../../../lib/cms/model";
export async function POST(req: Request) {
  try {
    if (
      !req.headers
        .get("content-type")
        ?.startsWith("application/x-www-form-urlencoded") ||
      Number(req.headers.get("content-length") ?? 0) > 8192
    )
      return json({ error: "invalid_request" }, 400);
    const body = await req.text();
    if (body.length > 8192) return json({ error: "invalid_request" }, 400);
    return json(
      await exchange(
        getSite(),
        new URLSearchParams(body),
        req.headers.get("authorization"),
        localGrant,
      ),
    );
  } catch (e) {
    const status = e instanceof CmsError ? e.status : 503;
    return json(
      {
        error:
          status === 401
            ? "invalid_client"
            : status === 400
              ? "invalid_grant"
              : "temporarily_unavailable",
      },
      status,
    );
  }
}
