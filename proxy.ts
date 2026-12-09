import { NextResponse, type NextRequest } from "next/server";
import { legacyAction } from "./lib/legacy-urls";
import { getSite } from "./lib/site";

export function proxy(req: NextRequest) {
  if (!["GET", "HEAD"].includes(req.method)) return NextResponse.next();
  const decision = legacyAction(
    getSite(),
    req.nextUrl.pathname,
    req.nextUrl.searchParams,
  );
  if (!decision) {
    const requestHeaders = new Headers(req.headers);
    const english = req.nextUrl.pathname.startsWith("/en/") ||
      req.nextUrl.searchParams.get("lang") === "en";
    requestHeaders.set("x-bk-page-language", english ? "en" : "nb");
    return NextResponse.next({ request: { headers: requestHeaders } });
  }
  if (decision.status === 308)
    return NextResponse.redirect(new URL(decision.destination, req.nextUrl.origin), 308);
  const gone = decision.status === 410;
  const title = gone ? "Siden er tatt ut av bruk" : "Siden ble ikke funnet";
  return new Response(
    req.method === "HEAD"
      ? null
      : `<!doctype html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><main style="margin:10vh auto;padding:1.4rem;max-width:44rem;font:1.1rem/1.65 system-ui;color:#203428"><h1>${title}</h1><p><a href="/sok">Søk på nettstedet</a> eller <a href="/">gå til forsiden</a>.</p></main></html>`,
    {
      status: decision.status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Robots-Tag": "noindex",
      },
    },
  );
}

export const config = {
  matcher: [
    "/((?!_next/|admin(?:/|$)|api/|images/|lyd/|login/|brand/|artikler/|wp-content/uploads/2012/10/.*\\.mp3$).*)",
  ],
};
