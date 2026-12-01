import { NextResponse } from "next/server";
import { getSite } from "../../../../lib/site";
import { logout, requireOrigin } from "../../../../lib/cms/auth";
import { errorResponse } from "../../../../lib/cms/http";
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    await logout(await getSite());
    return NextResponse.redirect(new URL("/admin/login", req.url), 303);
  } catch (error) {
    return errorResponse(error);
  }
}
