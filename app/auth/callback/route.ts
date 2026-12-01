import { NextResponse } from "next/server";
import { exchangeEditorLink } from "../../../lib/cms/supabase-editor";
import { getSite } from "../../../lib/site";

export async function GET(request: Request) {
  const next = new URL("/admin/login", request.url);
  try {
    await exchangeEditorLink(getSite(), request.url);
  } catch {
    next.searchParams.set("feil", "lenke");
  }
  const response = NextResponse.redirect(next, 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
}
